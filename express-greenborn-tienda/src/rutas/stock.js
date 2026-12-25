import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { paginar, reglasPaginacion } from '../util/comun.js';

export function registrarStock({ admin }, ctx) {
  admin.get(
    '/stock',
    'tienda_stock.ver',
    validar({ query: { q: { tipo: 'texto' }, bajo_minimo: { tipo: 'booleano' }, ...reglasPaginacion() } }),
    async (req, res) => {
      const { q, bajo_minimo, ...pagina } = req.datos.query;
      const consulta = ctx.knex('tienda_variantes as v')
        .join('tienda_productos as p', 'p.id', 'v.producto_id')
        .select('v.id as variante_id', 'v.producto_id', 'p.nombre', 'v.sku', 'v.stock_fisico', 'v.stock_reservado', 'v.stock_minimo', 'p.controla_stock')
        .orderBy('p.nombre')
        .orderBy('v.id');
      if (q) consulta.where((b) => b.where('p.nombre', 'like', `%${q}%`).orWhere('v.sku', 'like', `%${q}%`));
      if (bajo_minimo) consulta.whereRaw('v.stock_fisico - v.stock_reservado <= v.stock_minimo').where('p.controla_stock', true);
      ok(res, await paginar(consulta, pagina));
    },
  );

  admin.post(
    '/stock/ajustes',
    'tienda_stock.ajustar',
    validar({
      body: {
        variante_id: { tipo: 'entero', requerido: true, min: 1 },
        cantidad: { tipo: 'entero' },
        nuevo_fisico: { tipo: 'entero' },
        motivo: { tipo: 'texto', requerido: true, max: 255 },
      },
    }),
    async (req, res) => {
      const resultado = await ctx.knex.transaction(async (trx) => {
        const r = await ctx.servicios.stock.ajustar({ ...req.datos.body, usuario_id: req.user.id }, { trx, sinAviso: true });
        await ctx.servicios.auditoria.desdeReq(req, { accion: 'ajustar', recurso: 'stock', recurso_id: r.variante_id, cambios: req.datos.body }, { trx });
        return r;
      });
      await ctx.eventos.emitir('catalogo.cambiado', { variante_id: resultado.variante_id });
      ok(res, resultado);
    },
  );

  admin.get(
    '/stock/:variante_id/movimientos',
    'tienda_stock.ver',
    validar({ params: { variante_id: { tipo: 'entero', requerido: true, min: 1 } } }),
    async (req, res) => ok(res, await ctx.servicios.stock.movimientos(req.datos.params)),
  );
}
