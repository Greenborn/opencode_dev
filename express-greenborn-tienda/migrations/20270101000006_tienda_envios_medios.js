import { borrarTablas, sellos } from '../src/util/migracion.js';

export async function up(knex) {
  await knex.schema.createTable('tienda_envio_metodos', (t) => {
    t.increments('id');
    t.string('codigo', 60).notNullable().unique();
    t.string('nombre', 100).notNullable();
    t.string('tipo', 16).notNullable(); // zona | retiro | convenir
    t.string('direccion_retiro', 255).nullable();
    t.text('instrucciones').nullable();
    t.integer('orden').notNullable().defaultTo(0);
    t.boolean('activo').notNullable().defaultTo(true);
    sellos(t);
  });
  await knex.schema.createTable('tienda_envio_zonas', (t) => {
    t.increments('id');
    t.integer('metodo_id').notNullable().references('id').inTable('tienda_envio_metodos').onDelete('CASCADE');
    t.string('nombre', 100).notNullable();
    t.integer('costo_cent').notNullable();
    t.integer('gratis_desde_cent').nullable();
    t.integer('peso_maximo_g').nullable();
    t.string('plazo_texto', 100).nullable();
    t.integer('orden').notNullable().defaultTo(0);
    t.boolean('activa').notNullable().defaultTo(true);
    sellos(t);
    t.index(['metodo_id']);
    t.check('?? >= 0', ['costo_cent'], 'tienda_envio_zonas_costo');
  });
  await knex.schema.createTable('tienda_envio_zona_cp', (t) => {
    t.increments('id');
    t.integer('zona_id').notNullable().references('id').inTable('tienda_envio_zonas').onDelete('CASCADE');
    t.string('cp_desde', 4).notNullable();
    t.string('cp_hasta', 4).notNullable();
    t.index(['cp_desde', 'cp_hasta']);
    t.index(['zona_id']);
  });
  await knex.schema.createTable('tienda_medios_pago', (t) => {
    t.increments('id');
    t.string('codigo', 60).notNullable().unique();
    t.string('proveedor', 16).notNullable(); // mercado_pago | manual | whatsapp
    t.string('nombre', 100).notNullable();
    t.text('instrucciones_md').nullable();
    t.integer('ajuste_bp').notNullable().defaultTo(0); // negativo = descuento
    t.string('texto_cuotas', 150).nullable();
    t.integer('horas_reserva').nullable(); // null: se usa venta.reservaMinutos
    t.boolean('requiere_pago_previo').notNullable(); // true: nace pendiente_pago; false: a_confirmar
    t.integer('minimo_cent').nullable();
    t.integer('maximo_cent').nullable();
    t.integer('orden').notNullable().defaultTo(0);
    t.boolean('activo').notNullable().defaultTo(true);
    sellos(t);
  });
}

export async function down(knex) {
  await borrarTablas(knex, ['tienda_medios_pago', 'tienda_envio_zona_cp', 'tienda_envio_zonas', 'tienda_envio_metodos']);
}
