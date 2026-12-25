// Dueño: agente 3A. Firmas y contrato en CONTRATO.md.
import { crearPublico } from '../catalogo/publico.js';
import { agrupar, conAncestras, mapaPadres } from '../catalogo/comun.js';

const textoVariante = (valores) => valores.map((v) => `${v.atributo}: ${v.valor}`).join(', ');

export function crearServicioCatalogo(ctx) {
  const publico = crearPublico(ctx);

  async function valoresDeVariantes(db, ids) {
    const filas = await db('tienda_variante_valores as vv')
      .join('tienda_variantes as v', 'v.id', 'vv.variante_id')
      .join('tienda_atributos as a', 'a.id', 'vv.atributo_id')
      .join('tienda_atributo_valores as av', 'av.id', 'vv.valor_id')
      .leftJoin('tienda_producto_atributos as pa', function unir() {
        this.on('pa.producto_id', 'v.producto_id').andOn('pa.atributo_id', 'vv.atributo_id');
      })
      .whereIn('vv.variante_id', ids)
      .orderBy('pa.orden').orderBy('a.id')
      .select('vv.variante_id', 'a.nombre as atributo', 'av.valor');
    return agrupar(filas, 'variante_id');
  }

  const consultaVariantes = (db) => db('tienda_variantes as v')
    .join('tienda_productos as p', 'p.id', 'v.producto_id')
    .orderBy('v.id')
    .select('v.id as variante_id', 'v.producto_id', 'v.sku', 'p.nombre', 'p.slug', 'v.activa', 'p.estado as producto_estado',
      'p.modo_venta', 'p.controla_stock', 'p.permite_sin_stock', 'p.cantidad_minima', 'p.cantidad_maxima', 'p.multiplo',
      'v.stock_fisico', 'v.stock_reservado', 'p.iva_bp', 'p.otros_impuestos_bp', 'v.peso_g', 'p.peso_g as peso_producto_g',
      'p.marca_id', 'p.categoria_principal_id');

  return {
    publico,

    async obtenerVariantes({ ids }, { trx } = {}) {
      if (ids.length === 0) return [];
      const db = trx ?? ctx.knex;
      const filas = await consultaVariantes(db).whereIn('v.id', ids);
      if (filas.length === 0) return [];
      const productoIds = [...new Set(filas.map((f) => f.producto_id))];
      // En secuencia: dentro de una transacción hay una sola conexión.
      const valores = await valoresDeVariantes(db, filas.map((f) => f.variante_id));
      const categorias = agrupar(await db('tienda_producto_categorias').whereIn('producto_id', productoIds), 'producto_id');
      const padres = mapaPadres(await db('tienda_categorias').select('id', 'padre_id'));
      const imagenes = agrupar(await db('tienda_producto_imagenes').whereIn('producto_id', productoIds)
        .orderBy('orden').orderBy('id'), 'producto_id');

      return filas.map((f) => {
        const { peso_producto_g, categoria_principal_id, ...v } = f;
        const directas = (categorias.get(v.producto_id) ?? []).map((c) => c.categoria_id);
        if (categoria_principal_id !== null) directas.push(categoria_principal_id);
        const propias = imagenes.get(v.producto_id) ?? [];
        const imagen = propias.find((i) => i.variante_id === v.variante_id)
          ?? propias.find((i) => i.variante_id === null)
          ?? propias[0];
        return {
          ...v,
          variante_texto: textoVariante(valores.get(v.variante_id) ?? []),
          activa: Boolean(v.activa),
          vendible: v.producto_estado === 'publicado' && Boolean(v.activa) && v.modo_venta === 'online',
          controla_stock: Boolean(v.controla_stock),
          permite_sin_stock: Boolean(v.permite_sin_stock),
          peso_g: v.peso_g ?? peso_producto_g,
          categoria_ids: [...new Set(directas.flatMap((id) => conAncestras(padres, id)))],
          imagen_id: imagen ? imagen.imagen_id : null,
        };
      });
    },

    /** Para precios masivos: todas las variantes que cumplen, sin paginar. */
    async buscarVariantes({ q, categoria_id, marca_id, producto_ids } = {}, { trx } = {}) {
      const db = trx ?? ctx.knex;
      const consulta = consultaVariantes(db);
      if (marca_id !== undefined) consulta.where('p.marca_id', marca_id);
      if (producto_ids !== undefined) consulta.whereIn('p.id', producto_ids);
      if (categoria_id !== undefined) {
        const padres = mapaPadres(await db('tienda_categorias').select('id', 'padre_id'));
        const ids = [...padres.keys()].filter((id) => conAncestras(padres, id).includes(categoria_id));
        consulta.where((b) => b.whereIn('p.categoria_principal_id', ids).orWhereIn(
          'p.id', db('tienda_producto_categorias').whereIn('categoria_id', ids).select('producto_id'),
        ));
      }
      if (q) consulta.where((b) => b.where('p.nombre', 'like', `%${q}%`).orWhere('v.sku', 'like', `%${q}%`));
      const filas = await consulta;
      if (filas.length === 0) return [];
      const valores = await valoresDeVariantes(db, filas.map((f) => f.variante_id));
      return filas.map((f) => ({
        variante_id: f.variante_id,
        producto_id: f.producto_id,
        sku: f.sku,
        nombre: f.nombre,
        variante_texto: textoVariante(valores.get(f.variante_id) ?? []),
      }));
    },
  };
}
