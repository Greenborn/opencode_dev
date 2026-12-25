/**
 * Lecturas del generador: siempre de la base (nunca de `ctx.cache`), por lotes, y
 * sin guardar nada entre pasadas.
 */
import { agrupar, conAncestras, disponibilidad, mapaPadres } from '../catalogo/comun.js';
import { ahoraIso } from '../util/comun.js';
import { estaVigente } from '../dominio/promociones.js';

const TROZO = 500; // Límite cómodo de parámetros por consulta en SQLite.
const trozos = (lista) => Array.from({ length: Math.ceil(lista.length / TROZO) }, (_v, i) => lista.slice(i * TROZO, (i + 1) * TROZO));

export function crearLectura(ctx) {
  const publicados = () => ctx.knex('tienda_productos as p')
    .where('p.estado', 'publicado')
    .whereExists(ctx.knex('tienda_variantes as v').whereRaw('v.producto_id = p.id').where('v.activa', true).select('v.id'));

  async function enTrozos(ids, consulta) {
    const filas = [];
    for (const parte of trozos(ids)) filas.push(...await consulta(parte));
    return filas;
  }

  /** Primera imagen de cada producto, con el mismo orden que la ficha pública. */
  async function imagenes(ids) {
    const filas = await enTrozos(ids, (parte) => ctx.knex('tienda_producto_imagenes').whereIn('producto_id', parte)
      .orderByRaw('variante_id is not null').orderBy('orden').orderBy('id').select('producto_id', 'imagen_id', 'alt'));
    return agrupar(filas, 'producto_id');
  }

  return {
    imagenes,

    /** Índice liviano de lo publicado: sirve para obsoletos, listados y sitemap. */
    async productos() {
      return publicados().orderByRaw('p.destacado desc').orderBy('p.publicado_en', 'desc').orderBy('p.id', 'desc')
        .select('p.id', 'p.slug', 'p.nombre', 'p.actualizado_en', 'p.categoria_principal_id');
    },

    async categoriasDeProductos() {
      return agrupar(await ctx.knex('tienda_producto_categorias').select('producto_id', 'categoria_id'), 'producto_id');
    },

    /** Categorías visibles (ella y sus ancestras activas), con el mapa de padres. */
    async categorias() {
      const filas = await ctx.knex('tienda_categorias').orderBy('orden').orderBy('nombre')
        .select('id', 'padre_id', 'nombre', 'slug', 'descripcion', 'imagen_id', 'activa', 'actualizado_en');
      const todas = mapaPadres(filas);
      const porId = new Map(filas.map((c) => [c.id, c]));
      const visibles = filas.filter((c) => conAncestras(todas, c.id).every((id) => porId.has(id) && Boolean(porId.get(id).activa)));
      return { visibles, padres: mapaPadres(visibles), porId: new Map(visibles.map((c) => [c.id, c])) };
    },

    async paginas() {
      if (!ctx.config.modulos.paginas) return [];
      return ctx.knex('tienda_paginas').where({ publicada: true }).orderBy('orden').orderBy('id')
        .select('slug', 'titulo', 'contenido_md', 'actualizado_en');
    },

    async productosDeVariantes(ids) {
      const filas = await enTrozos(ids, (parte) => ctx.knex('tienda_variantes').whereIn('id', parte).select('producto_id'));
      return [...new Set(filas.map((f) => f.producto_id))];
    },

    /** Datos completos de un lote de productos publicados. */
    async detalle(ids, { listaId }) {
      const productos = await publicados().leftJoin('tienda_marcas as m', 'm.id', 'p.marca_id').whereIn('p.id', ids)
        .select('p.id', 'p.nombre', 'p.slug', 'p.descripcion_md', 'p.seo_titulo', 'p.seo_descripcion', 'p.modo_venta',
          'p.categoria_principal_id', 'p.controla_stock', 'p.permite_sin_stock', 'm.nombre as marca_nombre', 'm.activa as marca_activa');
      const variantes = await ctx.knex('tienda_variantes').whereIn('producto_id', ids).where({ activa: true }).orderBy('id')
        .select('id', 'producto_id', 'sku', 'stock_fisico', 'stock_reservado', 'stock_minimo');
      const variantesDe = agrupar(variantes, 'producto_id');
      const categoriasDe = agrupar(await ctx.knex('tienda_producto_categorias').whereIn('producto_id', ids), 'producto_id');
      const imagenesDe = await imagenes(ids);
      let precios = new Map();
      let promociones = [];
      if (listaId !== null) {
        precios = await ctx.servicios.precios.precioParaMostrar({ variante_ids: variantes.map((v) => v.id), lista_id: listaId });
        if (ctx.config.modulos.promociones) {
          const ahora = ahoraIso(ctx);
          promociones = (await ctx.knex('tienda_promociones').where({ activa: true }).whereNotNull('hasta'))
            .filter((p) => estaVigente(p, ahora));
        }
      }
      return productos.map((p) => {
        const propias = variantesDe.get(p.id) ?? [];
        // Sin precio publicado: a consultar, o precios solo para registrados.
        const conPrecio = p.modo_venta === 'consulta' ? [] : propias.map((v) => precios.get(v.id)).filter(Boolean);
        const aplicadas = new Set(conPrecio.map((x) => x.promocion_nombre).filter((n) => n !== null));
        const fines = promociones.filter((x) => aplicadas.has(x.nombre)).map((x) => x.hasta).sort();
        const directas = (categoriasDe.get(p.id) ?? []).map((c) => c.categoria_id);
        return {
          ...p,
          marca: p.marca_activa ? p.marca_nombre : null,
          sku: propias[0].sku,
          categoria_ids: [p.categoria_principal_id, ...directas].filter((id) => id !== null),
          imagenes: imagenesDe.get(p.id) ?? [],
          precios: conPrecio.map((x) => x.precio_cent),
          valido_hasta: fines.length > 0 ? fines[0] : null,
          disponible: propias.some((v) => disponibilidad({
            ...v, controla_stock: p.controla_stock, permite_sin_stock: p.permite_sin_stock,
          }) !== 'sin_stock'),
        };
      });
    },
  };
}
