/** Operaciones del panel sobre productos, variantes, imágenes y valores de atributos. */
import { conflicto, errorValidacion, ErrorTienda, noEncontrado } from '../errores.js';
import { enTransaccion, paginar, sellar, slugificar, ahoraIso } from '../util/comun.js';
import { agrupar, claveCombinacion, slugLibre } from './comun.js';
import { guardarImagen } from '../imagenes/subida.js';

const tiene = (objeto, clave) => Object.hasOwn(objeto, clave);

export function crearAdminCatalogo(ctx) {
  async function productoDe(db, id) {
    const p = await db('tienda_productos').where({ id }).first();
    if (!p) throw noEncontrado('El producto no existe');
    return p;
  }

  async function varianteDe(db, producto_id, id) {
    const v = await db('tienda_variantes').where({ id, producto_id }).first();
    if (!v) throw noEncontrado('La variante no existe');
    return v;
  }

  async function atributosDe(db, producto_id) {
    const filas = await db('tienda_producto_atributos').where({ producto_id }).orderBy('orden');
    return filas.map((f) => f.atributo_id);
  }

  async function exigirExistentes(db, tabla, ids, campo) {
    if (ids.length === 0) return;
    if (new Set(ids).size !== ids.length) throw errorValidacion({ [campo]: 'Hay valores repetidos' });
    const filas = await db(tabla).whereIn('id', ids).select('id');
    if (filas.length !== ids.length) throw errorValidacion({ [campo]: 'Hay referencias inexistentes' });
  }

  async function exigirSku(db, sku, excluirId = null) {
    const consulta = db('tienda_variantes').where({ sku });
    if (excluirId !== null) consulta.whereNot({ id: excluirId });
    if (await consulta.first('id')) throw conflicto('SKU_REPETIDO', `Ya existe una variante con el SKU ${sku}`);
  }

  /** Valida que haya un valor por cada atributo del producto y devuelve los pares. */
  async function paresDe(db, producto_id, valor_ids) {
    const atributos = await atributosDe(db, producto_id);
    const valores = valor_ids.length === 0 ? [] : await db('tienda_atributo_valores').whereIn('id', valor_ids);
    const usados = new Set(valores.map((v) => v.atributo_id));
    if (valores.length !== valor_ids.length || usados.size !== valores.length
      || valores.length !== atributos.length || atributos.some((a) => !usados.has(a))) {
      throw errorValidacion({ valor_ids: 'Debe haber exactamente un valor por cada atributo del producto' });
    }
    return valores.map((v) => ({ atributo_id: v.atributo_id, valor_id: v.id }));
  }

  async function exigirCombinacionLibre(db, producto_id, clave, excluirId = null) {
    const consulta = db('tienda_variantes').where({ producto_id, clave_combinacion: clave });
    if (excluirId !== null) consulta.whereNot({ id: excluirId });
    if (await consulta.first('id')) throw conflicto('COMBINACION_REPETIDA', 'Ya existe una variante con esa combinación');
  }

  async function guardarValores(db, variante_id, pares) {
    await db('tienda_variante_valores').where({ variante_id }).delete();
    if (pares.length > 0) await db('tienda_variante_valores').insert(pares.map((p) => ({ ...p, variante_id })));
  }

  async function guardarCategorias(db, producto_id, ids) {
    await db('tienda_producto_categorias').where({ producto_id }).delete();
    if (ids.length > 0) await db('tienda_producto_categorias').insert(ids.map((categoria_id) => ({ producto_id, categoria_id })));
  }

  async function guardarAtributos(db, producto_id, ids) {
    await db('tienda_producto_atributos').where({ producto_id }).delete();
    if (ids.length > 0) await db('tienda_producto_atributos').insert(ids.map((atributo_id, orden) => ({ producto_id, atributo_id, orden })));
  }

  /** Un producto publicado necesita variantes activas y todas con sus valores completos. */
  async function exigirPublicable(db, producto_id) {
    const variantes = await db('tienda_variantes').where({ producto_id, activa: true }).select('id', 'sku');
    if (variantes.length === 0) throw conflicto('NO_PUBLICABLE', 'El producto necesita al menos una variante activa');
    const atributos = await atributosDe(db, producto_id);
    if (atributos.length === 0) return;
    const valores = agrupar(await db('tienda_variante_valores').whereIn('variante_id', variantes.map((v) => v.id)), 'variante_id');
    const incompletas = variantes.filter((v) => (valores.get(v.id) ?? []).length !== atributos.length);
    if (incompletas.length > 0) {
      throw conflicto('NO_PUBLICABLE', `Faltan valores de atributos en: ${incompletas.map((v) => v.sku).join(', ')}`);
    }
  }

  const datosVariante = (datos) => Object.fromEntries(
    ['codigo_barras', 'activa', 'stock_minimo', 'peso_g'].filter((c) => tiene(datos, c)).map((c) => [c, datos[c]]),
  );

  async function insertarVariante(db, producto_id, datos) {
    const pares = await paresDe(db, producto_id, tiene(datos, 'valor_ids') ? datos.valor_ids : []);
    const clave = claveCombinacion(pares);
    await exigirCombinacionLibre(db, producto_id, clave);
    await exigirSku(db, datos.sku);
    const [{ id }] = await db('tienda_variantes').insert(sellar(ctx, {
      ...datosVariante(datos),
      producto_id,
      sku: datos.sku,
      clave_combinacion: clave,
      es_predeterminada: pares.length === 0,
    }, { nuevo: true })).returning('id');
    await guardarValores(db, id, pares);
    return id;
  }

  async function slugDe(db, datos, excluirId = null) {
    if (tiene(datos, 'slug') && datos.slug) {
      const slug = slugificar(datos.slug);
      if (!slug) throw errorValidacion({ slug: 'Slug inválido' });
      if (await slugLibre(db, 'tienda_productos', slug, { excluirId }) !== slug) {
        throw conflicto('SLUG_REPETIDO', `Ya existe un producto con el slug ${slug}`);
      }
      return slug;
    }
    if (!slugificar(datos.nombre)) throw errorValidacion({ nombre: 'Debe tener letras o números' });
    return slugLibre(db, 'tienda_productos', datos.nombre, { excluirId });
  }

  const api = {
    async listar({ q, estado, marca_id, categoria_id, pagina, por_pagina }) {
      const consulta = ctx.knex('tienda_productos as p')
        .leftJoin('tienda_marcas as m', 'm.id', 'p.marca_id')
        .select('p.id', 'p.nombre', 'p.slug', 'p.estado', 'p.modo_venta', 'p.destacado', 'p.marca_id', 'm.nombre as marca_nombre',
          'p.categoria_principal_id', 'p.actualizado_en')
        .orderBy('p.id', 'desc');
      if (q) {
        consulta.where((b) => b.where('p.nombre', 'like', `%${q}%`).orWhereIn(
          'p.id', ctx.knex('tienda_variantes').where('sku', 'like', `%${q}%`).select('producto_id'),
        ));
      }
      if (estado !== undefined) consulta.where('p.estado', estado);
      if (marca_id !== undefined) consulta.where('p.marca_id', marca_id);
      if (categoria_id !== undefined) {
        consulta.whereIn('p.id', ctx.knex('tienda_producto_categorias').where({ categoria_id }).select('producto_id'));
      }
      const resultado = await paginar(consulta, { pagina, por_pagina });
      const ids = resultado.items.map((p) => p.id);
      const variantes = agrupar(await ctx.knex('tienda_variantes').whereIn('producto_id', ids), 'producto_id');
      const imagenes = await ctx.knex('tienda_producto_imagenes').whereIn('producto_id', ids).orderBy('orden').orderBy('id');
      resultado.items = resultado.items.map((p) => {
        const propias = variantes.get(p.id) ?? [];
        const imagen = imagenes.find((i) => i.producto_id === p.id);
        return {
          ...p,
          destacado: Boolean(p.destacado),
          variantes_total: propias.length,
          stock_fisico: propias.reduce((t, v) => t + v.stock_fisico, 0),
          imagen_id: imagen ? imagen.imagen_id : null,
        };
      });
      return resultado;
    },

    async obtener(id) {
      const p = await productoDe(ctx.knex, id);
      const categorias = await ctx.knex('tienda_producto_categorias').where({ producto_id: id });
      const variantes = await ctx.knex('tienda_variantes').where({ producto_id: id }).orderBy('id');
      const ids = variantes.map((v) => v.id);
      const valores = agrupar(await ctx.knex('tienda_variante_valores').whereIn('variante_id', ids), 'variante_id');
      const precios = await ctx.knex('tienda_precios as pr')
        .join('tienda_listas_precios as l', 'l.id', 'pr.lista_id')
        .where('l.es_predeterminada', true)
        .whereIn('pr.variante_id', ids)
        .select('pr.variante_id', 'pr.precio_cent', 'pr.precio_tachado_cent');
      const imagenes = await ctx.knex('tienda_producto_imagenes').where({ producto_id: id }).orderBy('orden').orderBy('id')
        .select('id', 'imagen_id', 'variante_id', 'alt', 'orden');
      return {
        ...p,
        destacado: Boolean(p.destacado),
        controla_stock: Boolean(p.controla_stock),
        permite_sin_stock: Boolean(p.permite_sin_stock),
        categoria_ids: categorias.map((c) => c.categoria_id),
        atributo_ids: await atributosDe(ctx.knex, id),
        variantes: variantes.map((v) => {
          const precio = precios.find((x) => x.variante_id === v.id);
          return {
            ...v,
            activa: Boolean(v.activa),
            es_predeterminada: Boolean(v.es_predeterminada),
            valor_ids: (valores.get(v.id) ?? []).map((x) => x.valor_id),
            precio_cent: precio ? precio.precio_cent : null,
            precio_tachado_cent: precio ? precio.precio_tachado_cent : null,
          };
        }),
        imagenes,
      };
    },

    /** `datos`: columnas del producto más `categoria_ids`, `atributo_ids`, `variantes` y `sku`. */
    async crear(datos, { trx } = {}) {
      return enTransaccion(ctx, trx, async (db) => {
        const { categoria_ids = [], atributo_ids = [], variantes = [], sku, slug, ...producto } = datos;
        await exigirExistentes(db, 'tienda_atributos', atributo_ids, 'atributo_ids');
        if (atributo_ids.length > 0 && variantes.length === 0) {
          throw errorValidacion({ variantes: 'Un producto con atributos necesita al menos una variante' });
        }
        const categorias = [...categoria_ids];
        const principal = producto.categoria_principal_id;
        if (principal !== undefined && principal !== null && !categorias.includes(principal)) categorias.push(principal);
        await exigirExistentes(db, 'tienda_categorias', categorias, 'categoria_ids');
        if (tiene(producto, 'marca_id') && producto.marca_id !== null) {
          await exigirExistentes(db, 'tienda_marcas', [producto.marca_id], 'marca_id');
        }
        if (!tiene(producto, 'categoria_principal_id') && categorias.length > 0) [producto.categoria_principal_id] = categorias;
        if (!tiene(producto, 'iva_bp')) producto.iva_bp = ctx.config.precios.ivaPredeterminadoBp;
        producto.slug = await slugDe(db, { nombre: producto.nombre, slug });
        if (producto.estado === 'publicado') producto.publicado_en = ahoraIso(ctx);

        const [{ id }] = await db('tienda_productos').insert(sellar(ctx, producto, { nuevo: true })).returning('id');
        await guardarCategorias(db, id, categorias);
        await guardarAtributos(db, id, atributo_ids);
        let lista = variantes;
        if (lista.length === 0) lista = [{ sku: sku ? sku : `P${id}` }];
        for (const v of lista) await insertarVariante(db, id, v);
        if (producto.estado === 'publicado') await exigirPublicable(db, id);
        return id;
      });
    },

    async editar(id, datos, { trx } = {}) {
      return enTransaccion(ctx, trx, async (db) => {
        const actual = await productoDe(db, id);
        const { categoria_ids, atributo_ids, slug, ...producto } = datos;
        if (tiene(producto, 'marca_id') && producto.marca_id !== null) {
          await exigirExistentes(db, 'tienda_marcas', [producto.marca_id], 'marca_id');
        }
        if (slug !== undefined) producto.slug = await slugDe(db, { nombre: actual.nombre, slug }, id);
        if (categoria_ids !== undefined || tiene(producto, 'categoria_principal_id')) {
          const actuales = (await db('tienda_producto_categorias').where({ producto_id: id })).map((c) => c.categoria_id);
          const categorias = [...(categoria_ids === undefined ? actuales : categoria_ids)];
          let principal = tiene(producto, 'categoria_principal_id') ? producto.categoria_principal_id : actual.categoria_principal_id;
          if (tiene(producto, 'categoria_principal_id') && principal !== null && !categorias.includes(principal)) categorias.push(principal);
          if (principal !== null && !categorias.includes(principal)) principal = null;
          if (principal === null && categorias.length > 0) [principal] = categorias;
          await exigirExistentes(db, 'tienda_categorias', categorias, 'categoria_ids');
          await guardarCategorias(db, id, categorias);
          producto.categoria_principal_id = principal;
        }
        if (atributo_ids !== undefined) {
          const actuales = await atributosDe(db, id);
          const mismos = actuales.length === atributo_ids.length && atributo_ids.every((a) => actuales.includes(a));
          if (mismos) {
            await guardarAtributos(db, id, atributo_ids);
          } else {
            await exigirExistentes(db, 'tienda_atributos', atributo_ids, 'atributo_ids');
            const variantes = await db('tienda_variantes').where({ producto_id: id }).select('id');
            if (variantes.length > 1) {
              throw conflicto('ATRIBUTOS_EN_USO', 'Para cambiar los atributos el producto debe tener una sola variante');
            }
            await guardarAtributos(db, id, atributo_ids);
            // La variante que queda pierde sus valores: se completan editándola.
            for (const v of variantes) {
              await guardarValores(db, v.id, []);
              await db('tienda_variantes').where({ id: v.id })
                .update(sellar(ctx, { clave_combinacion: '', es_predeterminada: atributo_ids.length === 0 }));
            }
          }
        }
        const estado = tiene(producto, 'estado') ? producto.estado : actual.estado;
        if (estado === 'publicado' && actual.publicado_en === null) producto.publicado_en = ahoraIso(ctx);
        await db('tienda_productos').where({ id }).update(sellar(ctx, producto));
        if (estado === 'publicado' && (actual.estado !== 'publicado' || atributo_ids !== undefined)) await exigirPublicable(db, id);
        return id;
      });
    },

    /** Borra el producto; si ya tuvo movimientos o ventas, lo archiva. Devuelve también las imágenes a descartar. */
    async eliminar(id, { trx } = {}) {
      return enTransaccion(ctx, trx, async (db) => {
        await productoDe(db, id);
        const variantes = (await db('tienda_variantes').where({ producto_id: id })).map((v) => v.id);
        const conHistoria = (await db('tienda_stock_movimientos').whereIn('variante_id', variantes).first('id'))
          ?? (await db('tienda_pedido_items').where({ producto_id: id }).first('id'))
          ?? (await db('tienda_carrito_items').whereIn('variante_id', variantes).first('id'));
        if (conHistoria) {
          await db('tienda_productos').where({ id }).update(sellar(ctx, { estado: 'archivado' }));
          return { id, archivado: true, imagen_ids: [] };
        }
        const imagenes = await db('tienda_producto_imagenes').where({ producto_id: id }).select('imagen_id');
        await db('tienda_productos').where({ id }).delete();
        return { id, archivado: false, imagen_ids: imagenes.map((i) => i.imagen_id) };
      });
    },

    async crearVariante(producto_id, datos, { trx } = {}) {
      return enTransaccion(ctx, trx, async (db) => {
        const producto = await productoDe(db, producto_id);
        const id = await insertarVariante(db, producto_id, datos);
        if (producto.estado === 'publicado') await exigirPublicable(db, producto_id);
        return varianteDe(db, producto_id, id);
      });
    },

    async editarVariante(producto_id, id, datos, { trx } = {}) {
      return enTransaccion(ctx, trx, async (db) => {
        const producto = await productoDe(db, producto_id);
        await varianteDe(db, producto_id, id);
        const cambios = datosVariante(datos);
        if (tiene(datos, 'sku')) {
          await exigirSku(db, datos.sku, id);
          cambios.sku = datos.sku;
        }
        if (tiene(datos, 'valor_ids')) {
          const pares = await paresDe(db, producto_id, datos.valor_ids);
          cambios.clave_combinacion = claveCombinacion(pares);
          cambios.es_predeterminada = pares.length === 0;
          await exigirCombinacionLibre(db, producto_id, cambios.clave_combinacion, id);
          await guardarValores(db, id, pares);
        }
        await db('tienda_variantes').where({ id }).update(sellar(ctx, cambios));
        if (producto.estado === 'publicado') await exigirPublicable(db, producto_id);
        return varianteDe(db, producto_id, id);
      });
    },

    async eliminarVariante(producto_id, id, { trx } = {}) {
      return enTransaccion(ctx, trx, async (db) => {
        const producto = await productoDe(db, producto_id);
        await varianteDe(db, producto_id, id);
        const [{ total }] = await db('tienda_variantes').where({ producto_id }).count({ total: '*' });
        if (Number(total) <= 1) throw conflicto('ULTIMA_VARIANTE', 'El producto debe conservar al menos una variante');
        const usada = (await db('tienda_stock_movimientos').where({ variante_id: id }).first('id'))
          ?? (await db('tienda_pedido_items').where({ variante_id: id }).first('id'))
          ?? (await db('tienda_carrito_items').where({ variante_id: id }).first('id'));
        if (usada) throw conflicto('VARIANTE_EN_USO', 'La variante tiene movimientos o compras: desactivala');
        await db('tienda_variantes').where({ id }).delete();
        if (producto.estado === 'publicado') await exigirPublicable(db, producto_id);
        return { id };
      });
    },

    async agregarImagen(producto_id, { imagen_id, variante_id = null, alt = null, orden }, { trx } = {}) {
      return enTransaccion(ctx, trx, async (db) => {
        await productoDe(db, producto_id);
        if (variante_id !== null) await varianteDe(db, producto_id, variante_id);
        let posicion = orden;
        if (posicion === undefined) {
          const [{ maximo }] = await db('tienda_producto_imagenes').where({ producto_id }).max({ maximo: 'orden' });
          posicion = maximo === null ? 0 : maximo + 1;
        }
        const [{ id }] = await db('tienda_producto_imagenes')
          .insert(sellar(ctx, { producto_id, variante_id, imagen_id, alt, orden: posicion }, { nuevo: true })).returning('id');
        return { id, imagen_id, variante_id, alt, orden: posicion };
      });
    },

    async editarImagen(producto_id, id, datos, { trx } = {}) {
      return enTransaccion(ctx, trx, async (db) => {
        const fila = await db('tienda_producto_imagenes').where({ id, producto_id }).first();
        if (!fila) throw noEncontrado('La imagen no existe');
        if (tiene(datos, 'variante_id') && datos.variante_id !== null) await varianteDe(db, producto_id, datos.variante_id);
        await db('tienda_producto_imagenes').where({ id }).update(sellar(ctx, datos));
        return db('tienda_producto_imagenes').where({ id }).first('id', 'imagen_id', 'variante_id', 'alt', 'orden');
      });
    },

    async quitarImagen(producto_id, id, { trx } = {}) {
      return enTransaccion(ctx, trx, async (db) => {
        const fila = await db('tienda_producto_imagenes').where({ id, producto_id }).first();
        if (!fila) throw noEncontrado('La imagen no existe');
        await db('tienda_producto_imagenes').where({ id }).delete();
        return { id, imagen_id: fila.imagen_id };
      });
    },

    /** Guarda un archivo en el gestor inyectado; los errores del archivo conservan su código. */
    async guardarArchivo(cuerpo, nombre = null, recorte = null) {
      return guardarImagen(ctx, cuerpo, { nombre, recorte });
    },

    /** Elimina del gestor las imágenes que ya nadie usa. Un fallo se registra y no anula la operación. */
    async descartarImagenes(ids) {
      if (!ctx.imagenes) return;
      for (const imagen_id of new Set(ids)) {
        const usada = (await ctx.knex('tienda_producto_imagenes').where({ imagen_id }).first('id'))
          ?? (await ctx.knex('tienda_marcas').where({ imagen_id }).first('id'))
          ?? (await ctx.knex('tienda_categorias').where({ imagen_id }).first('id'))
          ?? (await ctx.knex('tienda_banners').where({ imagen_id }).orWhere({ imagen_movil_id: imagen_id }).first('id'))
          ?? (await ctx.knex('tienda_configuracion').whereIn('clave', ['marca.logoImagenId', 'pwa.iconoImagenId'])
            .where({ valor_json: JSON.stringify(imagen_id) }).first('clave'));
        if (usada) continue;
        try {
          await ctx.imagenes.eliminar(imagen_id);
        } catch (error) {
          ctx.logger.error(`[tienda] no se pudo eliminar la imagen ${imagen_id}:`, error);
        }
      }
    },

    async valores(atributo_id) {
      if (!(await ctx.knex('tienda_atributos').where({ id: atributo_id }).first('id'))) throw noEncontrado('El atributo no existe');
      return ctx.knex('tienda_atributo_valores').where({ atributo_id }).orderBy('orden').orderBy('id')
        .select('id', 'atributo_id', 'valor', 'color_hex', 'orden');
    },

    async guardarValor(atributo_id, id, datos) {
      const lista = await api.valores(atributo_id);
      if (id !== null && !lista.some((v) => v.id === id)) throw noEncontrado('El valor no existe');
      if (datos.valor !== undefined && lista.some((v) => v.id !== id && slugificar(v.valor) === slugificar(datos.valor))) {
        throw conflicto('VALOR_REPETIDO', 'Ese valor ya existe en el atributo');
      }
      let valorId = id;
      if (id === null) {
        const [fila] = await ctx.knex('tienda_atributo_valores')
          .insert(sellar(ctx, { ...datos, atributo_id }, { nuevo: true })).returning('id');
        valorId = fila.id;
      } else {
        await ctx.knex('tienda_atributo_valores').where({ id }).update(sellar(ctx, datos));
      }
      return ctx.knex('tienda_atributo_valores').where({ id: valorId }).first('id', 'atributo_id', 'valor', 'color_hex', 'orden');
    },

    async eliminarValor(atributo_id, id) {
      if (!(await ctx.knex('tienda_atributo_valores').where({ id, atributo_id }).first('id'))) throw noEncontrado('El valor no existe');
      if (await ctx.knex('tienda_variante_valores').where({ valor_id: id }).first('variante_id')) {
        throw conflicto('VALOR_EN_USO', 'Hay variantes que usan ese valor');
      }
      await ctx.knex('tienda_atributo_valores').where({ id }).delete();
      return { id };
    },
  };
  return api;
}
