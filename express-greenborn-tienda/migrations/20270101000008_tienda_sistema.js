import { borrarTablas, sellos } from '../src/util/migracion.js';

export async function up(knex) {
  await knex.schema.createTable('tienda_configuracion', (t) => {
    t.string('clave', 100).notNullable().primary();
    t.text('valor_json').notNullable();
    t.integer('version').notNullable().defaultTo(1);
    t.integer('actualizado_por').nullable();
    sellos(t);
  });
  await knex.schema.createTable('tienda_paginas', (t) => {
    t.increments('id');
    t.string('slug', 160).notNullable().unique();
    t.string('titulo', 200).notNullable();
    t.text('contenido_md').notNullable();
    t.string('tipo', 16).notNullable().defaultTo('contenido'); // legal | contenido
    t.boolean('publicada').notNullable().defaultTo(false);
    t.integer('orden').notNullable().defaultTo(0);
    sellos(t);
  });
  await knex.schema.createTable('tienda_banners', (t) => {
    t.increments('id');
    t.string('titulo', 200).notNullable();
    t.string('imagen_id', 64).nullable();
    t.string('imagen_movil_id', 64).nullable();
    t.string('enlace', 500).nullable();
    t.integer('orden').notNullable().defaultTo(0);
    t.string('desde', 32).nullable();
    t.string('hasta', 32).nullable();
    t.boolean('activo').notNullable().defaultTo(true);
    sellos(t);
  });
  await knex.schema.createTable('tienda_solicitudes', (t) => {
    t.increments('id');
    t.string('codigo', 24).notNullable().unique();
    t.string('tipo', 24).notNullable(); // arrepentimiento | contacto
    t.string('pedido_codigo', 24).nullable();
    t.string('nombre', 150).notNullable();
    t.string('email', 191).notNullable();
    t.text('mensaje').nullable();
    t.string('estado', 24).notNullable().defaultTo('nueva');
    sellos(t);
    t.index(['estado', 'creado_en']);
  });
  await knex.schema.createTable('tienda_idempotencia', (t) => {
    t.increments('id');
    t.string('ambito', 60).notNullable();
    t.string('clave', 128).notNullable();
    t.string('huella', 64).notNullable();
    t.string('estado', 16).notNullable(); // en_curso | completada
    t.integer('http_status').nullable();
    t.text('respuesta_json').nullable();
    t.string('vence_en', 32).notNullable();
    t.string('creado_en', 32).notNullable();
    t.unique(['ambito', 'clave']);
    t.index(['vence_en']);
  });
  await knex.schema.createTable('tienda_avisos', (t) => {
    t.increments('id');
    t.string('evento', 60).notNullable();
    t.string('destino', 191).notNullable();
    t.text('datos_json').notNullable();
    t.string('estado', 16).notNullable().defaultTo('pendiente'); // pendiente | enviado | fallido
    t.integer('intentos').notNullable().defaultTo(0);
    t.string('proximo_intento_en', 32).nullable();
    t.string('ultimo_error', 500).nullable();
    sellos(t);
    t.index(['estado', 'proximo_intento_en']);
  });
  await knex.schema.createTable('tienda_auditoria', (t) => {
    t.increments('id');
    t.integer('usuario_id').nullable();
    t.string('accion', 40).notNullable();
    t.string('recurso', 60).notNullable();
    t.string('recurso_id', 64).nullable();
    t.text('cambios_json').nullable();
    t.string('ip', 45).nullable();
    t.string('creado_en', 32).notNullable();
    t.index(['recurso', 'recurso_id']);
    t.index(['creado_en']);
  });
}

export async function down(knex) {
  await borrarTablas(knex, [
    'tienda_auditoria', 'tienda_avisos', 'tienda_idempotencia', 'tienda_solicitudes',
    'tienda_banners', 'tienda_paginas', 'tienda_configuracion',
  ]);
}
