import { borrarTablas, sellos } from '../src/util/migracion.js';

const domicilio = (t) => {
  t.string('codigo_postal', 10).nullable();
  t.string('localidad', 100).nullable();
  t.string('provincia', 100).nullable();
};

export async function up(knex) {
  await knex.schema.createTable('tienda_pedidos', (t) => {
    t.increments('id');
    t.string('codigo', 24).notNullable().unique();
    t.integer('usuario_id').nullable();
    t.string('token_acceso_hash', 64).notNullable();
    t.string('email', 191).notNullable();
    t.string('nombre', 100).notNullable();
    t.string('apellido', 100).nullable();
    t.string('telefono', 40).nullable();
    t.string('estado', 24).notNullable();
    t.string('estado_pago', 24).notNullable().defaultTo('pendiente');
    t.integer('medio_pago_id').nullable().references('id').inTable('tienda_medios_pago').onDelete('SET NULL');
    t.string('medio_pago_nombre', 100).notNullable();
    t.string('moneda', 3).notNullable();
    t.integer('lista_precio_id').nullable().references('id').inTable('tienda_listas_precios').onDelete('SET NULL');
    for (const c of ['subtotal_cent', 'descuento_promos_cent', 'descuento_cupon_cent', 'ajuste_pago_cent', 'envio_cent', 'total_cent', 'iva_cent', 'sin_impuestos_cent']) {
      t.integer(c).notNullable().defaultTo(0);
    }
    t.string('cupon_codigo', 40).nullable();
    t.string('notas_cliente', 1000).nullable();
    t.string('reserva_vence_en', 32).nullable();
    t.string('stock_estado', 16).notNullable(); // reservado | consumido | liberado
    t.string('motivo_revision', 255).nullable();
    t.string('confirmado_en', 32).nullable();
    t.string('cancelado_en', 32).nullable();
    t.integer('version').notNullable().defaultTo(1);
    sellos(t);
    t.index(['estado', 'creado_en']);
    t.index(['usuario_id', 'creado_en']);
    t.index(['reserva_vence_en']);
  });
  await knex.schema.createTable('tienda_pedido_items', (t) => {
    t.increments('id');
    t.integer('pedido_id').notNullable().references('id').inTable('tienda_pedidos').onDelete('CASCADE');
    t.integer('producto_id').nullable().references('id').inTable('tienda_productos').onDelete('SET NULL');
    t.integer('variante_id').nullable().references('id').inTable('tienda_variantes').onDelete('SET NULL');
    t.string('sku', 80).notNullable();
    t.string('nombre', 200).notNullable();
    t.string('variante_texto', 255).nullable();
    t.integer('cantidad').notNullable();
    t.integer('precio_lista_cent').notNullable();
    t.integer('precio_unitario_cent').notNullable();
    t.integer('descuento_cent').notNullable().defaultTo(0);
    t.integer('ajuste_cent').notNullable().defaultTo(0);
    t.integer('total_cent').notNullable();
    t.integer('iva_bp').notNullable();
    t.integer('iva_cent').notNullable();
    t.integer('otros_impuestos_bp').notNullable().defaultTo(0);
    t.string('promocion_nombre', 150).nullable();
    t.index(['pedido_id']);
  });
  await knex.schema.createTable('tienda_pedido_facturacion', (t) => {
    t.integer('pedido_id').notNullable().primary().references('id').inTable('tienda_pedidos').onDelete('CASCADE');
    t.string('tipo_persona', 16).nullable();
    t.string('razon_social', 200).nullable();
    t.string('tipo_documento', 8).nullable();
    t.string('numero_documento', 16).nullable();
    t.string('condicion_iva', 32).nullable();
    t.string('domicilio_fiscal', 255).nullable();
    domicilio(t);
    t.string('email', 191).nullable();
    t.string('estado', 24).notNullable().defaultTo('pendiente'); // pendiente | facturado_externo
    t.string('comprobante_numero', 60).nullable();
  });
  await knex.schema.createTable('tienda_pedido_entrega', (t) => {
    t.integer('pedido_id').notNullable().primary().references('id').inTable('tienda_pedidos').onDelete('CASCADE');
    t.string('metodo_codigo', 60).notNullable();
    t.string('metodo_nombre', 100).notNullable();
    t.string('tipo', 16).notNullable();
    t.string('zona_nombre', 100).nullable();
    t.string('destinatario', 150).nullable();
    t.string('telefono', 40).nullable();
    t.string('calle', 150).nullable();
    t.string('numero', 20).nullable();
    t.string('piso', 20).nullable();
    t.string('depto', 20).nullable();
    domicilio(t);
    t.string('referencias', 255).nullable();
    t.string('seguimiento_codigo', 100).nullable();
    t.string('seguimiento_url', 500).nullable();
  });
  await knex.schema.createTable('tienda_pedido_eventos', (t) => {
    t.increments('id');
    t.integer('pedido_id').notNullable().references('id').inTable('tienda_pedidos').onDelete('CASCADE');
    t.string('tipo', 40).notNullable();
    t.string('estado_anterior', 24).nullable();
    t.string('estado_nuevo', 24).nullable();
    t.string('actor', 16).notNullable();
    t.integer('usuario_id').nullable();
    t.boolean('visible_cliente').notNullable().defaultTo(false);
    t.string('detalle', 1000).nullable();
    t.string('creado_en', 32).notNullable();
    t.index(['pedido_id', 'creado_en']);
  });
  await knex.schema.createTable('tienda_pagos', (t) => {
    t.increments('id');
    t.integer('pedido_id').notNullable().references('id').inTable('tienda_pedidos').onDelete('RESTRICT');
    t.string('proveedor', 16).notNullable();
    t.integer('intento').notNullable();
    t.string('clave_idempotencia', 160).notNullable().unique();
    t.string('referencia_externa', 100).nullable();
    t.string('orden_externa_id', 100).nullable();
    t.string('pago_externo_id', 100).nullable();
    t.string('estado', 24).notNullable();
    t.string('estado_detalle', 100).nullable();
    t.integer('monto_cent').notNullable();
    t.integer('reembolsado_cent').notNullable().defaultTo(0);
    t.string('moneda', 3).notNullable();
    t.string('url_pago', 1000).nullable();
    t.string('vence_en', 32).nullable();
    t.string('comprobante_imagen_id', 64).nullable();
    t.string('aprobado_en', 32).nullable();
    sellos(t);
    t.unique(['proveedor', 'orden_externa_id']);
    t.unique(['pedido_id', 'intento']);
    t.index(['referencia_externa']);
  });
  await knex.schema.createTable('tienda_reembolsos', (t) => {
    t.increments('id');
    t.integer('pago_id').notNullable().references('id').inTable('tienda_pagos').onDelete('RESTRICT');
    t.string('clave_idempotencia', 160).notNullable().unique();
    t.string('externo_id', 100).nullable();
    t.integer('monto_cent').notNullable();
    t.string('estado', 24).notNullable();
    t.string('motivo', 255).nullable();
    t.integer('usuario_id').nullable();
    sellos(t);
    t.index(['pago_id']);
  });
}

export async function down(knex) {
  await borrarTablas(knex, [
    'tienda_reembolsos', 'tienda_pagos', 'tienda_pedido_eventos', 'tienda_pedido_entrega',
    'tienda_pedido_facturacion', 'tienda_pedido_items', 'tienda_pedidos',
  ]);
}
