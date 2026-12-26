// Dueño: agente 3A. Caché del catálogo público (ver docs/PLAN_TIENDA_GENERICA.md, 3.17).
import { crearBuscador } from '@greenborn/greenborn-busqueda-memoria';
import { ahoraIso } from '../util/comun.js';
import { agrupar, conAncestras, mapaPadres } from './comun.js';

const CLAVE = 'catalogo:snapshot';
const PALABRAS_VACIAS = ['de', 'la', 'el', 'los', 'las', 'con', 'para', 'y'];

/**
 * Snapshot del catálogo público, guardado en `ctx.cache` (greenborn-memory-cache) sin TTL.
 * Se arma desde la base y se reemplaza entero después de cada escritura confirmada
 * (eventos `catalogo.cambiado` y `precios.cambiados`, que se emiten después del commit).
 * Las consultas públicas se responden solo desde el snapshot.
 *
 * Excepción: un aviso de stock (solo ids de variantes) no relee el catálogo; actualiza el
 * stock físico y reservado de esas variantes. Los avisos que llegan juntos comparten lectura.
 *
 * Límite v1: la caché vive en el proceso. Con varias instancias, cada una tiene su copia.
 */
export function crearCacheCatalogo(ctx) {
  let generacion = 0;
  let cargando = null;
  let lote = null; // avisos de stock todavía sin leer: { ids, promesa }
  let cola = Promise.resolve();

  const leerStock = (ids) => ctx.knex('tienda_variantes').whereIn('id', ids).select('id', 'stock_fisico', 'stock_reservado');

  /**
   * Snapshot con el stock de `filas`. No modifica el anterior: una consulta en curso sigue
   * viendo datos coherentes. Las variantes que no están publicadas se ignoran.
   */
  function conStock(s, filas) {
    const variantesPorProducto = new Map(s.variantesPorProducto);
    for (const { id, stock_fisico, stock_reservado } of filas) {
      const productoId = s.productoDeVariante.get(id);
      if (productoId === undefined) continue;
      variantesPorProducto.set(productoId, variantesPorProducto.get(productoId)
        .map((v) => (v.id === id ? { ...v, stock_fisico, stock_reservado } : v)));
    }
    return { ...s, variantesPorProducto };
  }

  /** Lee el catálogo completo desde la base (solo publicados y variantes activas). */
  async function construir() {
    const db = ctx.knex;
    // Antes de leer: una vigencia que cambie durante la carga obliga a recargar.
    const ahora = ahoraIso(ctx);
    const [productos, variantes, valores, productoAtributos, productoCategorias, categorias, marcas, imagenes, listas, promociones, predeterminada] = await Promise.all([
      db('tienda_productos as p')
        .leftJoin('tienda_marcas as m', 'm.id', 'p.marca_id')
        .where('p.estado', 'publicado').orderBy('p.id')
        .select('p.id', 'p.nombre', 'p.slug', 'p.destacado', 'p.modo_venta', 'p.cantidad_minima', 'p.cantidad_maxima',
          'p.multiplo', 'p.publicado_en', 'p.actualizado_en', 'p.marca_id', 'p.categoria_principal_id', 'p.controla_stock', 'p.permite_sin_stock',
          'p.descripcion_md', 'p.iva_bp', 'p.otros_impuestos_bp', 'p.peso_g',
          'm.nombre as marca_nombre', 'm.slug as marca_slug', 'm.activa as marca_activa'),
      db('tienda_variantes as v').join('tienda_productos as p', 'p.id', 'v.producto_id')
        .where({ 'p.estado': 'publicado', 'v.activa': true }).orderBy('v.id')
        .select('v.id', 'v.producto_id', 'v.sku', 'v.codigo_barras', 'v.es_predeterminada', 'v.stock_fisico',
          'v.stock_reservado', 'v.stock_minimo', 'v.peso_g', 'p.peso_g as peso_producto_g'),
      db('tienda_variante_valores as vv')
        .join('tienda_variantes as v', 'v.id', 'vv.variante_id')
        .join('tienda_productos as p', 'p.id', 'v.producto_id')
        .join('tienda_atributos as a', 'a.id', 'vv.atributo_id')
        .join('tienda_atributo_valores as av', 'av.id', 'vv.valor_id')
        .where({ 'p.estado': 'publicado', 'v.activa': true })
        .select('vv.variante_id', 'v.producto_id', 'a.id as atributo_id', 'a.nombre as atributo', 'a.codigo',
          'a.tipo', 'a.orden as orden_atributo', 'av.id as valor_id', 'av.valor', 'av.color_hex', 'av.orden as orden_valor'),
      db('tienda_producto_atributos as pa')
        .join('tienda_atributos as a', 'a.id', 'pa.atributo_id')
        .orderBy('pa.orden')
        .select('pa.producto_id', 'a.id', 'a.nombre', 'a.codigo', 'a.tipo', 'pa.orden'),
      db('tienda_producto_categorias').select('producto_id', 'categoria_id'),
      db('tienda_categorias').orderBy('orden').orderBy('nombre')
        .select('id', 'padre_id', 'nombre', 'slug', 'descripcion', 'imagen_id', 'orden', 'activa'),
      db('tienda_marcas').where({ activa: true }).orderBy('nombre').select('id', 'nombre', 'slug', 'imagen_id'),
      db('tienda_producto_imagenes as i').join('tienda_productos as p', 'p.id', 'i.producto_id')
        .where('p.estado', 'publicado').orderByRaw('i.variante_id is not null').orderBy('i.orden').orderBy('i.id')
        .select('i.id', 'i.producto_id', 'i.imagen_id', 'i.variante_id', 'i.alt', 'i.orden'),
      db('tienda_listas_precios').where({ activa: true }).orderBy('id').select('id', 'es_predeterminada'),
      db('tienda_promociones').where({ activa: true }).select('desde', 'hasta'),
      ctx.servicios.precios.listaPredeterminada({}),
    ]);

    const padres = mapaPadres(categorias);
    const porId = new Map(categorias.map((c) => [c.id, c]));
    // Una categoría con una ancestra inactiva tampoco se muestra.
    const visibles = categorias
      .filter((c) => conAncestras(padres, c.id).every((id) => Boolean(porId.get(id).activa)))
      .map(({ activa, ...c }) => c);
    const categoriasDe = agrupar(productoCategorias, 'producto_id');
    const atributosDe = agrupar(productoAtributos, 'producto_id');
    const productoPorId = new Map(productos.map((p) => [p.id, p]));
    const variantesPorProducto = agrupar(variantes.map((v) => ({
      ...v,
      controla_stock: productoPorId.get(v.producto_id).controla_stock,
      permite_sin_stock: productoPorId.get(v.producto_id).permite_sin_stock,
    })), 'producto_id');
    const valoresPorVariante = agrupar(valores, 'variante_id');

    // Texto de la variante, igual que en el carrito: "Talle: M, Color: Rojo".
    const textoVariante = (variante) => {
      const orden = new Map((atributosDe.get(variante.producto_id) ?? []).map((a) => [a.id, a.orden]));
      return [...(valoresPorVariante.get(variante.id) ?? [])]
        .sort((a, b) => (orden.get(a.atributo_id) ?? Infinity) - (orden.get(b.atributo_id) ?? Infinity) || a.atributo_id - b.atributo_id)
        .map((v) => `${v.atributo}: ${v.valor}`).join(', ');
    };

    // Precios por lista de precios: misma lógica que precioParaMostrar (promociones, medios de pago).
    const precios = new Map();
    const ids = variantes.map((v) => v.id);
    for (const lista of listas) {
      precios.set(lista.id, await ctx.servicios.precios.precioParaMostrar({ variante_ids: ids, lista_id: lista.id }));
    }

    const buscador = crearBuscador({
      clave: (it) => it.id,
      nombre: (it) => it.texto,
      precio: () => -1,
      palabrasVacias: PALABRAS_VACIAS,
    });
    buscador.reconstruir(productos.map((p) => ({
      id: p.id,
      texto: [p.nombre, p.marca_activa ? p.marca_nombre : null,
        ...(variantesPorProducto.get(p.id) ?? []).flatMap((v) => [v.sku, v.codigo_barras])]
        .filter(Boolean).join(' '),
    })));

    // `hasta` está incluido en la vigencia: el precio cambia un milisegundo después.
    const proximos = promociones
      .flatMap(({ desde, hasta }) => [desde, hasta === null ? null : new Date(Date.parse(hasta) + 1).toISOString()])
      .filter((f) => f !== null && f > ahora)
      .sort();

    return {
      cargado_en: ahora,
      vigencia_proxima: proximos.length > 0 ? proximos[0] : null,
      predeterminada_id: predeterminada.id,
      listas_activas: new Set(listas.map((l) => l.id)),
      productos,
      productosPorId: productoPorId,
      productosPorSlug: new Map(productos.map((p) => [p.slug, p])),
      variantesPorProducto,
      productoDeVariante: new Map(variantes.map((v) => [v.id, v.producto_id])),
      categoriasDe,
      atributosDe,
      visibles,
      padres: mapaPadres(visibles),
      categoriasPorId: new Map(visibles.map((c) => [c.id, c])),
      marcas,
      imagenesDe: agrupar(imagenes, 'producto_id'),
      valoresPorVariante,
      textoVariante,
      precios,
      buscador,
      valoresPublicos: valores,
    };
  }

  /** Vence solo si hay una vigencia de promoción que ya empezó o terminó. */
  const vencido = (s) => s.vigencia_proxima !== null && ahoraIso(ctx) >= s.vigencia_proxima;

  /** Carga desde la base. Si llega una escritura mientras carga, el resultado no se guarda. */
  function cargarVersion() {
    // `stock`: variantes avisadas mientras carga; se releen antes de guardar el snapshot.
    const carga = { version: generacion, desde: ahoraIso(ctx), stock: new Set() };
    // Terminada (bien o mal) deja de compartirse: una carga fallida no se reutiliza.
    carga.promesa = construir().then(async (leido) => {
      let s = leido;
      while (carga.stock.size > 0 && carga.version === generacion) {
        const ids = [...carga.stock];
        carga.stock.clear();
        s = conStock(s, await leerStock(ids));
      }
      if (carga.version === generacion) ctx.cache.set(CLAVE, s, 0);
      // Ya no admite avisos: se suelta en el mismo paso en que se guarda.
      if (cargando === carga) cargando = null;
      return s;
    }).finally(() => {
      if (cargando === carga) cargando = null;
    });
    cargando = carga;
    return carga.promesa;
  }

  /** La carga en curso sirve si es posterior a la última escritura y a la vigencia que venció. */
  const sirve = (carga, guardado) => carga !== null && carga.version === generacion
    && (guardado === undefined || carga.desde >= guardado.vigencia_proxima);

  /** Aplica un lote de avisos de stock. Si no puede, recarga el catálogo completo. */
  async function aplicarStock(ids) {
    try {
      if (cargando !== null) {
        ids.forEach((id) => cargando.stock.add(id));
        await cargando.promesa;
        return;
      }
      // Sin snapshot no hay nada que actualizar: la próxima consulta lee la base.
      if (ctx.cache.get(CLAVE) === undefined) return;
      const version = generacion;
      const filas = await leerStock(ids);
      // Una recarga pedida mientras tanto lee después de este cambio y lo incluye.
      if (version !== generacion) return;
      const guardado = ctx.cache.get(CLAVE);
      if (guardado !== undefined) ctx.cache.set(CLAVE, conStock(guardado, filas), 0);
    } catch (error) {
      ctx.logger.error('[tienda] no se pudo actualizar el stock en la caché del catálogo, se recarga completa:', error);
      await recargar();
    }
  }

  /**
   * Reemplaza el snapshot después de una escritura confirmada. Si falla, registra el
   * error y vuelve a intentar una vez; si vuelve a fallar, deja la caché vacía para
   * que la próxima consulta la cargue (y muestre el error).
   */
  async function recargar() {
    generacion += 1;
    ctx.cache.delete(CLAVE);
    for (let intento = 1; intento <= 2; intento += 1) {
      try {
        await cargarVersion();
        return;
      } catch (error) {
        ctx.logger.error(`[tienda] no se pudo recargar la caché del catálogo (intento ${intento}):`, error);
      }
    }
    ctx.cache.delete(CLAVE);
  }

  return {
    recargar,

    /**
     * Actualiza el stock de las variantes dadas después de un cambio confirmado. Los avisos
     * se procesan de a un lote por vez; los que esperan turno se juntan en una sola lectura.
     */
    actualizarStock(variante_ids) {
      if (variante_ids.length === 0) return cola;
      if (lote === null) {
        const nuevo = { ids: new Set() };
        lote = nuevo;
        cola = cola.then(() => {
          lote = null;
          return aplicarStock([...nuevo.ids]);
        });
        nuevo.promesa = cola;
      }
      variante_ids.forEach((id) => lote.ids.add(id));
      return lote.promesa;
    },

    /** Snapshot vigente. Lo carga desde la base si no hay uno guardado o si venció una vigencia. */
    async leer() {
      const guardado = ctx.cache.get(CLAVE);
      if (guardado !== undefined && !vencido(guardado)) return guardado;
      if (sirve(cargando, guardado)) return cargando.promesa;
      return cargarVersion();
    },
  };
}
