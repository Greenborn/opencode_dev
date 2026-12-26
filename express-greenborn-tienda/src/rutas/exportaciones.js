// Exportación CSV del panel: mismos filtros y permisos de lectura que cada listado.
import { escribirCsv } from '../catalogo/csv.js';
import { crearAdminCatalogo } from '../catalogo/admin.js';
import { ErrorTienda } from '../errores.js';
import { validar } from '../middlewares/validar.js';
import { COLUMNAS } from '../servicios/importacion.js';
import { slugificar } from '../util/comun.js';
import { consultaClientes, filtrarClientes } from './clientes.js';
import { filtrarPedidos, reglasFiltroPedidos } from './pedidos.js';

export const MAXIMO_EXPORTACION = 10000;
const PAGINA = 500;

const COLUMNAS_PEDIDOS = [
  'codigo', 'creado_en', 'estado', 'estado_pago', 'medio_pago', 'moneda', 'total', 'email', 'nombre', 'apellido', 'motivo_revision',
];
const COLUMNAS_CLIENTES = ['email', 'nombre', 'apellido', 'telefono', 'lista_precio', 'email_verificado_en', 'anonimizado_en', 'creado_en'];

/** Centavos a texto "1234,50", el formato que admite la importación. */
function decimal(cent) {
  if (cent === null || cent === undefined) return null;
  const absoluto = Math.abs(cent);
  return `${cent < 0 ? '-' : ''}${Math.trunc(absoluto / 100)},${String(absoluto % 100).padStart(2, '0')}`;
}

function exigirTamano(total) {
  if (total > MAXIMO_EXPORTACION) {
    throw new ErrorTienda('EXPORTACION_DEMASIADO_GRANDE', `Son más de ${MAXIMO_EXPORTACION} filas: aplicá filtros para exportar menos`, { http: 400 });
  }
}

export function registrarExportaciones({ admin }, ctx) {
  const catalogo = crearAdminCatalogo(ctx);

  async function enviar(req, res, recurso, columnas, filas) {
    exigirTamano(filas.length);
    // Sin los valores de los filtros: la búsqueda puede ser un email.
    await ctx.servicios.auditoria.desdeReq(req, {
      accion: 'exportar', recurso, cambios: { filas: filas.length, filtros: Object.keys(req.datos.query) },
    });
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${recurso}.csv"`,
      'Cache-Control': 'no-store',
    });
    res.send(escribirCsv(columnas, filas));
  }

  if (ctx.config.venta.modo !== 'catalogo') {
    admin.get('/exportaciones/pedidos', 'tienda_pedidos.ver', validar({ query: reglasFiltroPedidos }), async (req, res) => {
      const consulta = ctx.knex('tienda_pedidos').orderBy('id', 'desc').limit(MAXIMO_EXPORTACION + 1)
        .select('codigo', 'creado_en', 'estado', 'estado_pago', 'medio_pago_nombre as medio_pago', 'moneda', 'total_cent',
          'email', 'nombre', 'apellido', 'motivo_revision');
      const filas = await filtrarPedidos(consulta, req.datos.query);
      await enviar(req, res, 'pedidos', COLUMNAS_PEDIDOS, filas.map((p) => ({ ...p, total: decimal(p.total_cent) })));
    });
  }

  admin.get('/exportaciones/clientes', 'tienda_clientes.ver', validar({ query: { q: { tipo: 'texto', max: 100 } } }), async (req, res) => {
    const consulta = consultaClientes(ctx.knex).orderBy('c.id', 'desc').limit(MAXIMO_EXPORTACION + 1);
    const filas = await filtrarClientes(consulta, req.datos.query);
    const listas = new Map((await ctx.knex('tienda_listas_precios').select('id', 'nombre')).map((l) => [l.id, l.nombre]));
    await enviar(req, res, 'clientes', COLUMNAS_CLIENTES, filas.map((c) => ({ ...c, lista_precio: listas.get(c.lista_precio_id) })));
  });

  /** Ruta "Ropa > Remeras"; vacía si algún nombre contiene `>` (la importación no podría leerla). */
  function rutaCategoria(categorias, id) {
    const nombres = [];
    for (let c = categorias.get(id); c; c = categorias.get(c.padre_id)) nombres.unshift(c.nombre);
    return nombres.some((n) => n.includes('>')) ? null : nombres.join(' > ');
  }

  /** "Talle=M|Color=Rojo"; vacío si no se puede representar sin ambigüedad. */
  function textoAtributos(pares) {
    if (pares.some((p) => !slugificar(p.nombre) || /[=|]/.test(`${p.nombre}${p.valor}`))) return null;
    return pares.map((p) => `${p.nombre}=${p.valor}`).join('|');
  }

  /** Una fila por variante de los productos indicados, con las columnas de la importación. */
  async function filasDeProductos(ids, categorias) {
    const productos = new Map((await ctx.knex('tienda_productos as p').leftJoin('tienda_marcas as m', 'm.id', 'p.marca_id')
      .whereIn('p.id', ids)
      .select('p.id', 'p.slug', 'p.nombre', 'p.descripcion_md', 'p.estado', 'p.categoria_principal_id', 'm.nombre as marca'))
      .map((p) => [p.id, p]));
    const variantes = await ctx.knex('tienda_variantes').whereIn('producto_id', ids).orderBy('id')
      .select('id', 'producto_id', 'sku', 'stock_fisico', 'codigo_barras', 'peso_g');
    const varianteIds = variantes.map((v) => v.id);
    const precios = new Map((await ctx.knex('tienda_precios as pr').join('tienda_listas_precios as l', 'l.id', 'pr.lista_id')
      .where('l.es_predeterminada', true).whereIn('pr.variante_id', varianteIds)
      .select('pr.variante_id', 'pr.precio_cent', 'pr.precio_tachado_cent'))
      .map((p) => [p.variante_id, p]));
    const pares = await ctx.knex('tienda_variante_valores as vv')
      .join('tienda_atributo_valores as v', 'v.id', 'vv.valor_id')
      .join('tienda_atributos as a', 'a.id', 'v.atributo_id')
      .whereIn('vv.variante_id', varianteIds).orderBy('a.id')
      .select('vv.variante_id', 'a.nombre', 'v.valor');

    return ids.flatMap((id) => {
      const p = productos.get(id);
      return variantes.filter((v) => v.producto_id === id).map((v) => {
        const precio = precios.get(v.id);
        return {
          sku: v.sku,
          slug: p.slug,
          nombre: p.nombre,
          descripcion: p.descripcion_md,
          marca: p.marca,
          categoria: rutaCategoria(categorias, p.categoria_principal_id),
          atributos: textoAtributos(pares.filter((x) => x.variante_id === v.id)),
          precio: precio ? decimal(precio.precio_cent) : null,
          precio_tachado: precio ? decimal(precio.precio_tachado_cent) : null,
          // La importación no admite stock negativo: vacío significa "no cambiar".
          stock: v.stock_fisico < 0 ? null : v.stock_fisico,
          estado: p.estado,
          codigo_barras: v.codigo_barras,
          peso_g: v.peso_g,
        };
      });
    });
  }

  admin.get('/exportaciones/productos', 'tienda_productos.ver', validar({
    query: {
      q: { tipo: 'texto', max: 100 },
      estado: { tipo: 'opcion', valores: ['borrador', 'publicado', 'archivado'] },
      marca_id: { tipo: 'entero', min: 1 },
      categoria_id: { tipo: 'entero', min: 1 },
    },
  }), async (req, res) => {
    const categorias = new Map((await ctx.knex('tienda_categorias').select('id', 'nombre', 'padre_id')).map((c) => [c.id, c]));
    const filas = [];
    for (let pagina = 1; ; pagina += 1) {
      // Se reutiliza el listado del panel para que los filtros sean los mismos.
      const { items, total } = await catalogo.listar({ ...req.datos.query, pagina, por_pagina: PAGINA });
      exigirTamano(total);
      if (items.length > 0) filas.push(...await filasDeProductos(items.map((p) => p.id), categorias));
      if (pagina * PAGINA >= total) break;
    }
    await enviar(req, res, 'productos', COLUMNAS, filas);
  });
}
