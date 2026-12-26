// Dueño: agente 4A. Consulta del comprador y gestión desde el panel.
import { pedidoAdmin, pedidoPublico } from '../compra/presentacion.js';
import { ESTADOS, ESTADOS_PAGO } from '../dominio/estados.js';
import { noEncontrado } from '../errores.js';
import { validar } from '../middlewares/validar.js';
import { ok } from '../respuesta.js';
import { paginar, reglasPaginacion } from '../util/comun.js';

const codigo = { params: { codigo: { tipo: 'texto', requerido: true, max: 24 } } };
const id = { id: { tipo: 'entero', requerido: true, min: 1 } };
const fecha = { tipo: 'texto', max: 32, patron: /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/ };
const RESUMEN = ['id', 'codigo', 'estado', 'estado_pago', 'medio_pago_nombre', 'moneda', 'total_cent', 'creado_en'];

/** Filtros del listado del panel; los comparte la exportación CSV. */
export const reglasFiltroPedidos = {
  estado: { tipo: 'opcion', valores: ESTADOS },
  estado_pago: { tipo: 'opcion', valores: ESTADOS_PAGO },
  q: { tipo: 'texto', max: 100 },
  desde: fecha,
  hasta: fecha,
};

export function filtrarPedidos(consulta, { estado, estado_pago, q, desde, hasta }) {
  if (estado) consulta.where({ estado });
  if (estado_pago) consulta.where({ estado_pago });
  if (desde) consulta.where('creado_en', '>=', desde);
  // Una fecha sin hora incluye todo ese día.
  if (hasta) consulta.where('creado_en', '<=', hasta.includes('T') ? hasta : `${hasta}T23:59:59.999Z`);
  if (q) {
    consulta.where((b) => b.where('codigo', 'like', `%${q}%`).orWhere('email', 'like', `%${q}%`)
      .orWhere('nombre', 'like', `%${q}%`).orWhere('apellido', 'like', `%${q}%`));
  }
  return consulta;
}

export function registrarPedidos({ publica, cliente, admin }, ctx) {
  const pedidos = () => ctx.servicios.pedidos;

  publica.get('/pedidos/:codigo', ctx.limite('consultaPedido'), validar(codigo), async (req, res) => {
    const token = req.get('X-Pedido-Token');
    const usuario_id = req.user ? req.user.id : null;
    const pedido = await pedidos().autorizar({ ...req.datos.params, usuario_id, token });
    ok(res, await pedidoPublico(ctx.knex, pedido));
  });

  // Mismo acceso que el resto de las acciones del pedido: su dueño o `X-Pedido-Token`.
  const autorizado = async (req, res, next) => {
    req.pedido = await pedidos().autorizar({
      codigo: req.datos.params.codigo, usuario_id: req.user ? req.user.id : null, token: req.get('X-Pedido-Token'),
    });
    next();
  };
  const medio = { tipo: 'texto', requerido: true, max: 60 };

  publica.post('/pedidos/:codigo/medio-pago/cotizar', ctx.limite('cambioMedio'), validar({ ...codigo, body: { medio_pago_codigo: medio } }),
    autorizado, async (req, res) => ok(res, await ctx.servicios.cambioMedio.cotizar({ pedido: req.pedido, ...req.datos.body })));

  publica.post('/pedidos/:codigo/medio-pago', ctx.limite('cambioMedio'), validar({
    ...codigo, body: { medio_pago_codigo: medio, total_esperado_cent: { tipo: 'entero', requerido: true, min: 0 } },
  }), autorizado, ctx.idempotencia('medio_pago'), async (req, res) => {
    const usuario_id = req.user ? req.user.id : null;
    const { pago_id } = await ctx.servicios.cambioMedio.cambiar({ pedido: req.pedido, usuario_id, ...req.datos.body });
    const pedido = await pedidos().obtener({ id: req.pedido.id });
    let url_pago = null;
    // Si la orden no se puede crear ahora, el comprador la reintenta con `POST /pedidos/:codigo/pago`.
    if (pago_id !== null && pedido.estado === 'pendiente_pago') ({ url_pago } = await ctx.servicios.pagos.iniciar({ pago_id }));
    ok(res, { pedido: await pedidoPublico(ctx.knex, pedido), pago: { url_pago } });
  });

  async function propio(req) {
    const pedido = await ctx.knex('tienda_pedidos').where({ codigo: req.datos.params.codigo, usuario_id: req.user.id }).first();
    if (!pedido) throw noEncontrado('El pedido no existe');
    return pedido;
  }

  cliente.get('/mi/pedidos', validar({ query: reglasPaginacion(50, 10) }), async (req, res) => {
    const consulta = ctx.knex('tienda_pedidos').where({ usuario_id: req.user.id }).orderBy('id', 'desc')
      .select(...RESUMEN.filter((c) => c !== 'id'));
    ok(res, await paginar(consulta, req.datos.query));
  });
  cliente.get('/mi/pedidos/:codigo', validar(codigo), async (req, res) => ok(res, await pedidoPublico(ctx.knex, await propio(req))));
  cliente.post('/mi/pedidos/:codigo/cancelar', validar(codigo), async (req, res) => {
    const pedido = await propio(req);
    const nuevo = await pedidos().transicionar({
      pedido_id: pedido.id, hacia: 'cancelado', actor: 'cliente', usuario_id: req.user.id, detalle: 'Cancelado por el cliente',
    });
    ok(res, await pedidoPublico(ctx.knex, nuevo));
  });

  admin.get('/pedidos', 'tienda_pedidos.ver', validar({
    query: { ...reglasFiltroPedidos, ...reglasPaginacion() },
  }), async (req, res) => {
    const { pagina, por_pagina, ...filtros } = req.datos.query;
    const consulta = ctx.knex('tienda_pedidos').orderBy('id', 'desc').select(...RESUMEN, 'email', 'nombre', 'apellido', 'motivo_revision');
    ok(res, await paginar(filtrarPedidos(consulta, filtros), { pagina, por_pagina }));
  });

  const detalle = async (pedido_id) => pedidoAdmin(ctx.knex, await pedidos().obtener({ id: pedido_id }));

  admin.get('/pedidos/:id', 'tienda_pedidos.ver', validar({ params: id }), async (req, res) => ok(res, await detalle(req.datos.params.id)));

  admin.post('/pedidos/:id/transicion', 'tienda_pedidos.gestionar', validar({
    params: id,
    body: {
      hacia: { tipo: 'opcion', valores: ESTADOS, requerido: true },
      detalle: { tipo: 'texto', nulo: true, max: 1000 },
      reponer_stock: { tipo: 'booleano' },
      seguimiento_codigo: { tipo: 'texto', nulo: true, max: 100 },
      seguimiento_url: { tipo: 'texto', nulo: true, max: 500, patron: /^https?:\/\/\S+$/ },
    },
  }), async (req, res) => {
    const pedido_id = req.datos.params.id;
    await pedidos().transicionar({ ...req.datos.body, pedido_id, actor: 'admin', usuario_id: req.user.id });
    await ctx.servicios.auditoria.desdeReq(req, {
      accion: 'transicion', recurso: 'pedidos', recurso_id: pedido_id,
      cambios: { hacia: req.datos.body.hacia, reponer_stock: req.datos.body.reponer_stock === true },
    });
    ok(res, await detalle(pedido_id));
  });

  admin.post('/pedidos/:id/notas', 'tienda_pedidos.gestionar', validar({
    params: id,
    body: { nota: { tipo: 'texto', requerido: true, max: 1000 }, visible_cliente: { tipo: 'booleano', porDefecto: false } },
  }), async (req, res) => {
    const pedido_id = req.datos.params.id;
    await ctx.knex.transaction(async (trx) => {
      await pedidos().agregarNota({ ...req.datos.body, pedido_id, usuario_id: req.user.id }, { trx });
      await ctx.servicios.auditoria.desdeReq(req, {
        accion: 'nota', recurso: 'pedidos', recurso_id: pedido_id, cambios: { visible_cliente: req.datos.body.visible_cliente },
      }, { trx });
    });
    ok(res, await detalle(pedido_id), 201);
  });
}
