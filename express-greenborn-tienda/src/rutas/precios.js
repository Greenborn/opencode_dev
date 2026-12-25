// Dueño: agente 3B. Rutas del panel: listas, precios, actualización masiva, promociones y cupones.
import { noEncontrado } from '../errores.js';
import { validar } from '../middlewares/validar.js';
import { ok } from '../respuesta.js';
import { TIPOS_ALCANCE, TIPOS_PROMOCION } from '../dominio/promociones.js';
import { crearListas } from '../precios/listas.js';
import { crearMasivo } from '../precios/masivo.js';
import { crearPromociones } from '../precios/promociones.js';
import { opcionesCrudCupones } from '../precios/cuponesAbm.js';
import { borrarPrecio } from '../precios/escritura.js';
import { paginar, reglasPaginacion } from '../util/comun.js';

const id = { tipo: 'entero', min: 1 };
const idRequerido = { ...id, requerido: true };
const paginacion = reglasPaginacion();
const porId = validar({ params: { id: idRequerido } });
const porVariante = { variante_id: idRequerido };

const codigoLista = { tipo: 'texto', max: 60, patron: /^[a-z0-9_-]+$/ };
const nombreLista = { tipo: 'texto', min: 1, max: 100 };

const FILTRO = {
  q: { tipo: 'texto', max: 100 },
  categoria_id: id,
  marca_id: id,
  producto_ids: { tipo: 'lista', max: 500, elemento: id },
};

const MASIVO = {
  lista_id: id,
  filtro: { tipo: 'objeto', requerido: true, campos: FILTRO },
  operacion: {
    tipo: 'objeto',
    requerido: true,
    campos: {
      tipo: { tipo: 'opcion', valores: ['porcentaje', 'monto', 'fijar'], requerido: true },
      valor: { tipo: 'entero', requerido: true, min: -100000000000, max: 100000000000 },
      redondeo_cent: { tipo: 'entero', min: 1 },
      tachado: { tipo: 'opcion', valores: ['mantener', 'anterior', 'borrar'], porDefecto: 'mantener' },
    },
  },
};

const PROMOCION = {
  nombre: { tipo: 'texto', requerido: true, max: 150 },
  tipo: { tipo: 'opcion', valores: TIPOS_PROMOCION, requerido: true },
  valor: { tipo: 'entero', requerido: true, min: 1 },
  cantidad_minima: { tipo: 'entero', min: 1, porDefecto: 1 },
  prioridad: { tipo: 'entero', porDefecto: 0 },
  desde: { tipo: 'texto', nulo: true, porDefecto: null, max: 40 },
  hasta: { tipo: 'texto', nulo: true, porDefecto: null, max: 40 },
  activa: { tipo: 'booleano', porDefecto: true },
  alcances: {
    tipo: 'lista',
    requerido: true,
    min: 1,
    elemento: {
      tipo: 'objeto',
      campos: {
        tipo: { tipo: 'opcion', valores: TIPOS_ALCANCE, requerido: true },
        referencia_id: { ...id, nulo: true },
      },
    },
  },
};

export function registrarPrecios({ admin }, ctx) {
  const listas = crearListas(ctx);
  const masivo = crearMasivo(ctx);
  const auditar = (req, accion, recurso, recurso_id, cambios = null) =>
    ctx.servicios.auditoria.desdeReq(req, { accion, recurso, recurso_id, cambios });
  const quien = (req) => ({ usuario_id: req.user.id, ip: req.ip });

  /** `precio.modificado`, solo si el valor cambió. Un fallo acá no anula el cambio ya confirmado. */
  async function avisarPrecio({ variante_id, lista_id, anterior_cent, nuevo_cent }) {
    if (anterior_cent === nuevo_cent) return;
    try {
      const { sku } = await ctx.knex('tienda_variantes').where({ id: variante_id }).first('sku');
      await ctx.eventos.emitir('precio.modificado', { variante_id, sku, lista_id, anterior_cent, nuevo_cent });
    } catch (error) {
      ctx.logger.error(`[tienda] no se pudo avisar el cambio de precio de la variante ${variante_id}:`, error);
    }
  }

  // --- Listas ---
  admin.get('/listas-precios', 'tienda_precios.ver', async (_req, res) => ok(res, await listas.listar()));
  admin.post('/listas-precios', 'tienda_precios.editar', validar({
    body: {
      codigo: { ...codigoLista, requerido: true },
      nombre: { ...nombreLista, requerido: true },
      es_predeterminada: { tipo: 'booleano', porDefecto: false },
      activa: { tipo: 'booleano', porDefecto: true },
    },
  }), async (req, res) => {
    const lista = await listas.guardar(undefined, req.datos.body);
    await ctx.eventos.emitir('precios.cambiados', {});
    await auditar(req, 'crear', 'listas_precios', lista.id, req.datos.body);
    ok(res, lista, 201);
  });
  admin.put('/listas-precios/:id', 'tienda_precios.editar', validar({
    params: { id: idRequerido },
    body: { codigo: codigoLista, nombre: nombreLista, es_predeterminada: { tipo: 'booleano' }, activa: { tipo: 'booleano' } },
  }), async (req, res) => {
    const lista = await listas.guardar(req.datos.params.id, req.datos.body);
    await ctx.eventos.emitir('precios.cambiados', {});
    await auditar(req, 'editar', 'listas_precios', lista.id, req.datos.body);
    ok(res, lista);
  });
  admin.delete('/listas-precios/:id', 'tienda_precios.editar', porId, async (req, res) => {
    await listas.eliminar(req.datos.params.id);
    await ctx.eventos.emitir('precios.cambiados', {});
    await auditar(req, 'eliminar', 'listas_precios', req.datos.params.id);
    ok(res, { id: req.datos.params.id });
  });

  // --- Actualización masiva ---
  admin.post('/precios/masivo/previsualizar', 'tienda_precios.masivo', validar({ body: MASIVO }),
    async (req, res) => ok(res, await masivo.previsualizar(req.datos.body)));
  admin.post('/precios/masivo/aplicar', 'tienda_precios.masivo', validar({
    body: { ...MASIVO, huella: { tipo: 'texto', requerido: true, max: 64 } },
  }), async (req, res) => ok(res, await masivo.aplicar({ ...req.datos.body, ...quien(req) })));
  admin.get('/precios/masivo/lotes', 'tienda_precios.masivo', validar({ query: paginacion }),
    async (req, res) => ok(res, await masivo.lotes(req.datos.query)));
  admin.post('/precios/masivo/lotes/:id/revertir', 'tienda_precios.masivo', validar({
    params: { id: { tipo: 'texto', requerido: true, max: 64 } },
    body: { omitir_modificados: { tipo: 'booleano', porDefecto: false } },
  }), async (req, res) => ok(res, await masivo.revertir({ lote_id: req.datos.params.id, ...req.datos.body, ...quien(req) })));

  // --- Precios por variante ---
  async function listaPedida(lista_id) {
    if (lista_id === undefined) return ctx.servicios.precios.listaPredeterminada();
    const lista = await ctx.knex('tienda_listas_precios').where({ id: lista_id }).first();
    if (!lista) throw noEncontrado('La lista de precios no existe');
    return lista;
  }

  admin.get('/precios', 'tienda_precios.ver', validar({
    query: { lista_id: id, q: FILTRO.q, categoria_id: id, marca_id: id, ...paginacion },
  }), async (req, res) => {
    const { lista_id, pagina, por_pagina, ...filtro } = req.datos.query;
    const lista = await listaPedida(lista_id);
    const variantes = await ctx.servicios.catalogo.buscarVariantes(filtro);
    const items = variantes.slice((pagina - 1) * por_pagina, pagina * por_pagina);
    const filas = await ctx.knex('tienda_precios').where({ lista_id: lista.id }).whereIn('variante_id', items.map((v) => v.variante_id));
    const precios = new Map(filas.map((f) => [f.variante_id, f]));
    ok(res, {
      lista_id: lista.id,
      items: items.map((v) => {
        const p = precios.get(v.variante_id);
        return { ...v, precio_cent: p ? p.precio_cent : null, precio_tachado_cent: p ? p.precio_tachado_cent : null };
      }),
      total: variantes.length,
      pagina,
      por_pagina,
    });
  });

  admin.get('/precios/:variante_id/historial', 'tienda_precios.ver', validar({
    params: porVariante, query: { lista_id: id, ...paginacion },
  }), async (req, res) => {
    const { lista_id, ...pag } = req.datos.query;
    const consulta = ctx.knex('tienda_precios_historial').where({ variante_id: req.datos.params.variante_id }).orderBy('id', 'desc');
    if (lista_id !== undefined) consulta.where({ lista_id });
    ok(res, await paginar(consulta, pag));
  });

  admin.put('/precios/:variante_id', 'tienda_precios.editar', validar({
    params: porVariante,
    body: {
      lista_id: id,
      precio_cent: { tipo: 'entero', requerido: true, min: 1 },
      precio_tachado_cent: { tipo: 'entero', nulo: true, min: 1 },
    },
  }), async (req, res) => {
    const { variante_id } = req.datos.params;
    const fila = await ctx.servicios.precios.fijarPrecio({ ...req.datos.body, variante_id, origen: 'manual', usuario_id: req.user.id });
    await avisarPrecio({ variante_id, lista_id: fila.lista_id, anterior_cent: fila.anterior_cent, nuevo_cent: fila.precio_cent });
    await auditar(req, 'editar', 'precios', variante_id, req.datos.body);
    ok(res, {
      variante_id, lista_id: fila.lista_id, precio_cent: fila.precio_cent, precio_tachado_cent: fila.precio_tachado_cent,
    });
  });

  admin.delete('/precios/:variante_id', 'tienda_precios.editar', validar({ params: porVariante, query: { lista_id: id } }), async (req, res) => {
    const { variante_id } = req.datos.params;
    const lista = await listaPedida(req.datos.query.lista_id);
    const borrado = await ctx.knex.transaction((trx) => borrarPrecio(ctx, trx, { lista_id: lista.id, variante_id, origen: 'manual', usuario_id: req.user.id }));
    if (!borrado) throw noEncontrado('La variante no tiene precio en esa lista');
    await ctx.eventos.emitir('precios.cambiados', { variante_ids: [variante_id] });
    await avisarPrecio({ variante_id, lista_id: lista.id, anterior_cent: borrado.anterior_cent, nuevo_cent: null });
    await auditar(req, 'eliminar', 'precios', variante_id, { lista_id: lista.id });
    ok(res, { variante_id, lista_id: lista.id });
  });

  // --- Promociones ---
  if (ctx.config.modulos.promociones) {
    const promociones = crearPromociones(ctx);
    admin.get('/promociones', 'tienda_promociones.listar', validar({ query: paginacion }),
      async (req, res) => ok(res, await promociones.listar(req.datos.query)));
    admin.get('/promociones/:id', 'tienda_promociones.ver', porId,
      async (req, res) => ok(res, await promociones.obtener(req.datos.params.id)));
    admin.post('/promociones', 'tienda_promociones.crear', validar({ body: PROMOCION }), async (req, res) => {
      const promocion = await promociones.guardar(undefined, req.datos.body);
      await auditar(req, 'crear', 'promociones', promocion.id, req.datos.body);
      ok(res, promocion, 201);
    });
    admin.put('/promociones/:id', 'tienda_promociones.editar', validar({ params: { id: idRequerido }, body: PROMOCION }), async (req, res) => {
      const promocion = await promociones.guardar(req.datos.params.id, req.datos.body);
      await auditar(req, 'editar', 'promociones', promocion.id, req.datos.body);
      ok(res, promocion);
    });
    admin.delete('/promociones/:id', 'tienda_promociones.eliminar', porId, async (req, res) => {
      await promociones.eliminar(req.datos.params.id);
      await auditar(req, 'eliminar', 'promociones', req.datos.params.id);
      ok(res, { id: req.datos.params.id });
    });
  }

  // --- Cupones ---
  if (ctx.config.modulos.cupones) admin.crud('/cupones', opcionesCrudCupones(ctx));
}
