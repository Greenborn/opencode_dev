import { borrarTablas, sellos } from '../src/util/migracion.js';

export async function up(knex) {
  await knex.schema.createTable('tienda_marcas', (t) => {
    t.increments('id');
    t.string('nombre', 150).notNullable();
    t.string('slug', 160).notNullable().unique();
    t.string('imagen_id', 64).nullable();
    t.boolean('activa').notNullable().defaultTo(true);
    sellos(t);
  });
  await knex.schema.createTable('tienda_categorias', (t) => {
    t.increments('id');
    t.integer('padre_id').nullable().references('id').inTable('tienda_categorias').onDelete('RESTRICT');
    t.string('nombre', 150).notNullable();
    t.string('slug', 160).notNullable().unique();
    t.text('descripcion').nullable();
    t.string('imagen_id', 64).nullable();
    t.integer('orden').notNullable().defaultTo(0);
    t.boolean('activa').notNullable().defaultTo(true);
    sellos(t);
    t.index(['padre_id', 'orden']);
  });
  await knex.schema.createTable('tienda_productos', (t) => {
    t.increments('id');
    t.string('nombre', 200).notNullable();
    t.string('slug', 210).notNullable().unique();
    t.text('descripcion_md').nullable();
    t.integer('marca_id').nullable().references('id').inTable('tienda_marcas').onDelete('RESTRICT');
    t.integer('categoria_principal_id').nullable().references('id').inTable('tienda_categorias').onDelete('SET NULL');
    t.string('estado', 16).notNullable().defaultTo('borrador'); // borrador | publicado | archivado
    t.string('modo_venta', 16).notNullable().defaultTo('online'); // online | consulta
    t.boolean('destacado').notNullable().defaultTo(false);
    t.boolean('controla_stock').notNullable().defaultTo(true);
    t.boolean('permite_sin_stock').notNullable().defaultTo(false);
    t.integer('cantidad_minima').notNullable().defaultTo(1);
    t.integer('cantidad_maxima').nullable();
    t.integer('multiplo').notNullable().defaultTo(1);
    t.integer('iva_bp').notNullable();
    t.integer('otros_impuestos_bp').notNullable().defaultTo(0);
    t.integer('peso_g').nullable();
    t.integer('alto_mm').nullable();
    t.integer('ancho_mm').nullable();
    t.integer('largo_mm').nullable();
    t.string('seo_titulo', 200).nullable();
    t.string('seo_descripcion', 320).nullable();
    t.string('publicado_en', 32).nullable();
    sellos(t);
    t.index(['estado', 'destacado']);
    t.index(['marca_id']);
  });
  await knex.schema.createTable('tienda_producto_categorias', (t) => {
    t.integer('producto_id').notNullable().references('id').inTable('tienda_productos').onDelete('CASCADE');
    t.integer('categoria_id').notNullable().references('id').inTable('tienda_categorias').onDelete('CASCADE');
    t.primary(['producto_id', 'categoria_id']);
    t.index(['categoria_id']);
  });
  await knex.schema.createTable('tienda_atributos', (t) => {
    t.increments('id');
    t.string('nombre', 100).notNullable();
    t.string('codigo', 60).notNullable().unique();
    t.string('tipo', 16).notNullable().defaultTo('texto'); // texto | color
    t.integer('orden').notNullable().defaultTo(0);
    sellos(t);
  });
  await knex.schema.createTable('tienda_atributo_valores', (t) => {
    t.increments('id');
    t.integer('atributo_id').notNullable().references('id').inTable('tienda_atributos').onDelete('CASCADE');
    t.string('valor', 100).notNullable();
    t.string('color_hex', 7).nullable();
    t.integer('orden').notNullable().defaultTo(0);
    sellos(t);
    t.unique(['atributo_id', 'valor']);
  });
  await knex.schema.createTable('tienda_producto_atributos', (t) => {
    t.integer('producto_id').notNullable().references('id').inTable('tienda_productos').onDelete('CASCADE');
    t.integer('atributo_id').notNullable().references('id').inTable('tienda_atributos').onDelete('RESTRICT');
    t.integer('orden').notNullable().defaultTo(0);
    t.primary(['producto_id', 'atributo_id']);
  });
  await knex.schema.createTable('tienda_variantes', (t) => {
    t.increments('id');
    t.integer('producto_id').notNullable().references('id').inTable('tienda_productos').onDelete('CASCADE');
    t.string('sku', 80).notNullable().unique();
    t.string('codigo_barras', 80).nullable();
    t.string('clave_combinacion', 255).notNullable().defaultTo('');
    t.boolean('es_predeterminada').notNullable().defaultTo(false);
    t.boolean('activa').notNullable().defaultTo(true);
    t.integer('stock_fisico').notNullable().defaultTo(0);
    t.integer('stock_reservado').notNullable().defaultTo(0);
    t.integer('stock_minimo').notNullable().defaultTo(0);
    t.integer('peso_g').nullable();
    sellos(t);
    t.unique(['producto_id', 'clave_combinacion']);
    t.check('?? >= 0', ['stock_reservado'], 'tienda_variantes_reservado');
  });
  await knex.schema.createTable('tienda_variante_valores', (t) => {
    t.integer('variante_id').notNullable().references('id').inTable('tienda_variantes').onDelete('CASCADE');
    t.integer('atributo_id').notNullable().references('id').inTable('tienda_atributos').onDelete('RESTRICT');
    t.integer('valor_id').notNullable().references('id').inTable('tienda_atributo_valores').onDelete('RESTRICT');
    t.primary(['variante_id', 'atributo_id']);
  });
  await knex.schema.createTable('tienda_producto_imagenes', (t) => {
    t.increments('id');
    t.integer('producto_id').notNullable().references('id').inTable('tienda_productos').onDelete('CASCADE');
    t.integer('variante_id').nullable().references('id').inTable('tienda_variantes').onDelete('SET NULL');
    t.string('imagen_id', 64).notNullable();
    t.string('alt', 200).nullable();
    t.integer('orden').notNullable().defaultTo(0);
    sellos(t);
    t.index(['producto_id', 'orden']);
  });
  await knex.schema.createTable('tienda_stock_movimientos', (t) => {
    t.increments('id');
    t.integer('variante_id').notNullable().references('id').inTable('tienda_variantes').onDelete('RESTRICT');
    t.string('tipo', 16).notNullable(); // ajuste | importacion | reserva | liberacion | venta | devolucion
    t.integer('cantidad').notNullable();
    t.integer('fisico_resultante').notNullable();
    t.integer('reservado_resultante').notNullable();
    t.integer('pedido_id').nullable();
    t.integer('usuario_id').nullable();
    t.string('motivo', 255).nullable();
    t.string('creado_en', 32).notNullable();
    t.index(['variante_id', 'creado_en']);
    t.index(['pedido_id']);
  });
}

export async function down(knex) {
  await borrarTablas(knex, [
    'tienda_stock_movimientos', 'tienda_producto_imagenes', 'tienda_variante_valores', 'tienda_variantes',
    'tienda_producto_atributos', 'tienda_atributo_valores', 'tienda_atributos', 'tienda_producto_categorias',
    'tienda_productos', 'tienda_categorias', 'tienda_marcas',
  ]);
}
