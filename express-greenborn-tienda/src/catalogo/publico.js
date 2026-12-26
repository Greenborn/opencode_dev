import { errorValidacion, noEncontrado } from '../errores.js';
import { agrupar, conAncestras, disponibilidad, mejorDisponibilidad } from './comun.js';
import { crearCacheCatalogo } from './cache.js';

/**
 * Consultas públicas del catálogo. Todas se responden desde el snapshot de `cache.js`
 * (que refleja la base después de cada escritura confirmada). Solo productos publicados
 * y variantes activas; nunca el stock exacto.
 * La lista de precios del cliente se resuelve con `clientes.listaPrecioDe`: es la única
 * lectura de la base en una consulta autenticada.
 */
export function crearPublico(ctx) {
  const cache = crearCacheCatalogo(ctx);
  // Con ids de variantes y sin producto, el aviso es de stock (ajuste, reserva, liberación
  // o venta). Cualquier otro cambio del catálogo recarga todo.
  ctx.eventos.en('catalogo.cambiado', ({ producto_id, variante_id, variante_ids }) => {
    if (producto_id === undefined && variante_ids !== undefined) return cache.actualizarStock(variante_ids);
    if (producto_id === undefined && variante_id !== undefined) return cache.actualizarStock([variante_id]);
    return cache.recargar();
  });
  ctx.eventos.en('precios.cambiados', () => cache.recargar());

  const ocultaPrecios = (usuario_id) => ctx.config.venta.mostrarPrecios === 'registrados' && usuario_id === null;

  /** Marca activa del producto, como `{ nombre, slug }`; `null` si no tiene o está inactiva. */
  const marcaDe = (p) => (p.marca_activa ? { nombre: p.marca_nombre, slug: p.marca_slug } : null);

  /** Precios de la lista del usuario (o la predeterminada). Mapa variante_id -> precio mostrable. */
  async function preciosDe(s, usuario_id) {
    if (ocultaPrecios(usuario_id)) return new Map();
    let lista = s.predeterminada_id;
    if (usuario_id !== null) {
      const id = await ctx.servicios.clientes.listaPrecioDe({ usuario_id });
      if (id && s.listas_activas.has(id)) lista = id;
    }
    return s.precios.get(lista) ?? new Map();
  }

  /** Precio "desde" de un producto: el de su variante activa más barata. */
  function resumenPrecio(variantes, mapa) {
    const lista = variantes.map((v) => mapa.get(v.id)).filter(Boolean);
    if (lista.length === 0) return { precio: null, precio_desde: false };
    const menor = lista.reduce((a, b) => (b.precio_cent < a.precio_cent ? b : a));
    return { precio: menor, precio_desde: lista.some((p) => p.precio_cent !== menor.precio_cent) };
  }

  const enOferta = (p) => p.precio_cent < p.precio_lista_cent
    || (p.precio_tachado_cent !== null && p.precio_tachado_cent > p.precio_cent);

  const imagenPrincipal = (s, productoId) => {
    const lista = s.imagenesDe.get(productoId) ?? [];
    return lista.length > 0 ? lista[0].imagen_id : null;
  };

  return {
    cache,

    async categorias() {
      return (await cache.leer()).visibles;
    },

    async marcas() {
      return (await cache.leer()).marcas;
    },

    /** Atributos y valores presentes en productos publicados (para los filtros). */
    async atributos() {
      const s = await cache.leer();
      const porAtributo = new Map();
      const filas = [...s.valoresPublicos].sort((a, b) => a.orden_atributo - b.orden_atributo || a.atributo_id - b.atributo_id
        || a.orden_valor - b.orden_valor || a.valor_id - b.valor_id);
      for (const f of filas) {
        if (!porAtributo.has(f.atributo_id)) {
          porAtributo.set(f.atributo_id, { id: f.atributo_id, nombre: f.atributo, codigo: f.codigo, tipo: f.tipo, valores: [] });
        }
        const grupo = porAtributo.get(f.atributo_id);
        if (!grupo.valores.some((v) => v.id === f.valor_id)) {
          grupo.valores.push({ id: f.valor_id, valor: f.valor, color_hex: f.color_hex });
        }
      }
      return [...porAtributo.values()];
    },

    async listar(filtros, usuario_id) {
      const s = await cache.leer();
      const { q, categoria, marca, atributos, precio_min, precio_max, oferta, disponible, destacado, pagina, por_pagina } = filtros;
      let { orden } = filtros;
      if (orden === undefined) orden = q ? 'relevancia' : 'destacados';
      const porPrecio = precio_min !== undefined || precio_max !== undefined || oferta === true
        || orden === 'precio_asc' || orden === 'precio_desc';
      if (porPrecio && ocultaPrecios(usuario_id)) throw errorValidacion({ precio: 'Iniciá sesión para filtrar u ordenar por precio' });
      const vacio = { items: [], total: 0, pagina, por_pagina };

      let productos = [...s.productos];
      if (destacado !== undefined) productos = productos.filter((p) => Boolean(p.destacado) === destacado);
      if (marca) {
        const slugs = marca.split(',');
        productos = productos.filter((p) => marcaDe(p) !== null && slugs.includes(p.marca_slug));
      }
      if (categoria) {
        const elegida = s.visibles.find((c) => c.slug === categoria);
        if (!elegida) return vacio;
        const ids = new Set(s.visibles.filter((c) => conAncestras(s.padres, c.id).includes(elegida.id)).map((c) => c.id));
        productos = productos.filter((p) => ids.has(p.categoria_principal_id)
          || (s.categoriasDe.get(p.id) ?? []).some((c) => ids.has(c.categoria_id)));
      }

      let posicion = null;
      if (q) {
        const encontrados = s.buscador.ranking(q);
        posicion = new Map(encontrados.map((r, i) => [r.item.id, i]));
        productos = productos.filter((p) => posicion.has(p.id));
      }
      productos = productos.filter((p) => (s.variantesPorProducto.get(p.id) ?? []).length > 0);
      if (productos.length === 0) return vacio;

      const variantes = new Map(productos.map((p) => [p.id, s.variantesPorProducto.get(p.id)]));

      // Atributos: alguno de los valores de cada atributo, y todos en una misma variante.
      if (atributos) {
        const ids = atributos.split(',').map(Number);
        if (ids.some((n) => !Number.isSafeInteger(n) || n <= 0)) throw errorValidacion({ atributos: 'Lista de ids separados por coma' });
        // Un valor sin atributo conocido forma su propio grupo: nunca cumple, así que no hay resultados.
        const atributoDe = new Map(s.valoresPublicos.map((v) => [v.valor_id, v.atributo_id]));
        const grupos = [...agrupar(ids.map((id) => ({ id, atributo_id: atributoDe.get(id) ?? `sin-${id}` })), 'atributo_id').values()]
          .map((g) => g.map((v) => v.id));
        const cumple = (v) => grupos.every((g) => (s.valoresPorVariante.get(v.id) ?? []).some((f) => g.includes(f.valor_id)));
        for (const [id, lista] of variantes) variantes.set(id, lista.filter(cumple));
        productos = productos.filter((p) => (variantes.get(p.id) ?? []).length > 0);
      }
      if (disponible === true) {
        productos = productos.filter((p) => variantes.get(p.id).some((v) => disponibilidad(v) !== 'sin_stock'));
      }

      const mapaPrecios = await preciosDe(s, usuario_id);
      if (porPrecio) {
        productos = productos.filter((p) => {
          const deVariantes = variantes.get(p.id).map((v) => mapaPrecios.get(v.id)).filter(Boolean);
          if (oferta === true && !deVariantes.some(enOferta)) return false;
          if (precio_min === undefined && precio_max === undefined) return true;
          return deVariantes.some((x) => (precio_min === undefined || x.precio_cent >= precio_min)
            && (precio_max === undefined || x.precio_cent <= precio_max));
        });
      }

      const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.id - b.id;
      const porFecha = (a, b) => String(b.publicado_en).localeCompare(String(a.publicado_en)) || b.id - a.id;
      const porImporte = (sentido) => (a, b) => {
        const x = resumenPrecio(variantes.get(a.id), mapaPrecios).precio;
        const y = resumenPrecio(variantes.get(b.id), mapaPrecios).precio;
        // Sin precio, al final en ambos sentidos.
        if (!x || !y) return Number(!x) - Number(!y) || porNombre(a, b);
        return (x.precio_cent - y.precio_cent) * sentido || porNombre(a, b);
      };
      const comparadores = {
        relevancia: posicion ? (a, b) => posicion.get(a.id) - posicion.get(b.id) : porNombre,
        nombre: porNombre,
        nuevos: porFecha,
        destacados: (a, b) => Number(b.destacado) - Number(a.destacado) || porFecha(a, b),
        precio_asc: porImporte(1),
        precio_desc: porImporte(-1),
      };
      productos.sort(comparadores[orden]);

      const elegidos = productos.slice((pagina - 1) * por_pagina, pagina * por_pagina);
      const items = elegidos.map((p) => {
        const lista = variantes.get(p.id);
        const marcaP = marcaDe(p);
        return {
          id: p.id,
          nombre: p.nombre,
          slug: p.slug,
          marca: marcaP,
          destacado: Boolean(p.destacado),
          modo_venta: p.modo_venta,
          cantidad_minima: p.cantidad_minima,
          multiplo: p.multiplo,
          imagen_id: imagenPrincipal(s, p.id),
          disponibilidad: mejorDisponibilidad(lista.map(disponibilidad)),
          variante_id: lista.length === 1 && lista[0].es_predeterminada ? lista[0].id : null,
          ...resumenPrecio(lista, mapaPrecios),
        };
      });
      return { items, total: productos.length, pagina, por_pagina };
    },

    async sugerencias(q) {
      const s = await cache.leer();
      const elegidos = s.buscador.ranking(q).filter((r) => r.grupo === 1).map((r) => s.productosPorId.get(r.item.id))
        .slice(0, 8);
      return elegidos.map((p) => ({ nombre: p.nombre, slug: p.slug, imagen_id: imagenPrincipal(s, p.id) }));
    },

    async ficha(slug, usuario_id) {
      const s = await cache.leer();
      const p = s.productosPorSlug.get(slug);
      if (!p) throw noEncontrado('El producto no existe');
      const variantes = s.variantesPorProducto.get(p.id) ?? [];
      if (variantes.length === 0) throw noEncontrado('El producto no existe');
      const ids = variantes.map((v) => v.id);
      const mapaPrecios = await preciosDe(s, usuario_id);
      const porId = s.categoriasPorId;
      const enlace = (c) => ({ id: c.id, nombre: c.nombre, slug: c.slug });
      const propias = s.categoriasDe.get(p.id) ?? [];
      // Sin categoría principal visible, las migas salen de la primera categoría que lo sea.
      const base = [p.categoria_principal_id, ...propias.map((c) => c.categoria_id)].find((id) => porId.has(id));
      const migas = base === undefined
        ? []
        : conAncestras(s.padres, base).reverse().map((id) => enlace(porId.get(id)));
      const marca = s.marcas.find((m) => m.id === p.marca_id);
      const valores = [...s.valoresPorVariante.values()].flat().filter((f) => ids.includes(f.variante_id))
        .sort((a, b) => a.orden_valor - b.orden_valor || a.valor_id - b.valor_id);
      const atributos = (s.atributosDe.get(p.id) ?? []).map((a) => ({
        id: a.id,
        nombre: a.nombre,
        codigo: a.codigo,
        tipo: a.tipo,
        valores: [...new Map(valores.filter((v) => v.atributo_id === a.id)
          .map((v) => [v.valor_id, { id: v.valor_id, valor: v.valor, color_hex: v.color_hex }])).values()],
      }));
      const salida = variantes.map((v) => ({
        id: v.id,
        sku: v.sku,
        predeterminada: Boolean(v.es_predeterminada),
        valor_ids: (s.valoresPorVariante.get(v.id) ?? []).map((x) => x.valor_id),
        disponibilidad: disponibilidad(v),
        precio: mapaPrecios.has(v.id) ? mapaPrecios.get(v.id) : null,
      }));
      const imagenes = (s.imagenesDe.get(p.id) ?? [])
        .filter((i) => i.variante_id === null || ids.includes(i.variante_id))
        .sort((a, b) => a.orden - b.orden || a.id - b.id)
        .map((i) => ({ id: i.id, imagen_id: i.imagen_id, variante_id: i.variante_id, alt: i.alt }));
      return {
        id: p.id,
        nombre: p.nombre,
        slug: p.slug,
        descripcion_md: p.descripcion_md,
        marca: marca ? { id: marca.id, nombre: marca.nombre, slug: marca.slug } : null,
        categorias: propias.filter((c) => porId.has(c.categoria_id)).map((c) => enlace(porId.get(c.categoria_id))),
        migas,
        destacado: Boolean(p.destacado),
        modo_venta: p.modo_venta,
        cantidad_minima: p.cantidad_minima,
        cantidad_maxima: p.cantidad_maxima,
        multiplo: p.multiplo,
        disponibilidad: mejorDisponibilidad(salida.map((v) => v.disponibilidad)),
        ...resumenPrecio(variantes, mapaPrecios),
        atributos,
        variantes: salida,
        imagenes,
      };
    },
  };
}
