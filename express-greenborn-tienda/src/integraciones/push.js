/**
 * Avisos push de cambios de estado de pedidos (3.16), apagado por defecto. Usa el
 * objeto de `createNotificaciones` del proyecto, creado con `userField: 'user'`.
 */
import express from 'express';
import { errorValidacion, noEncontrado } from '../errores.js';
import { envolver } from '../middlewares/errores.js';

export const AVISOS = Object.freeze({
  'pedido.confirmado': 'fue confirmado',
  'pedido.en_preparacion': 'está en preparación',
  'pedido.enviado': 'fue enviado',
  'pedido.listo_para_retirar': 'está listo para retirar',
  'pedido.entregado': 'fue entregado',
  'pedido.cancelado': 'fue cancelado',
  'pedido.expirado': 'venció',
  'pedido.en_revision': 'está en revisión',
});

/** El servidor hace peticiones a este destino: solo HTTPS a un nombre público. */
function destinoValido(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 1024 || !URL.canParse(endpoint)) return false;
  const { protocol, hostname } = new URL(endpoint);
  return protocol === 'https:' && hostname.includes('.') && !hostname.startsWith('[') && !/^[\d.]+$/.test(hostname)
    && !/\.(local|localhost|internal)$/i.test(hostname);
}

export function montarPush(ctx, router) {
  const guardia = envolver(async (req, res, next) => {
    // La ruta de prueba del paquete envía a todos los suscriptos: no se expone.
    const ruta = req.path.replace(/\/+$/, '').toLowerCase();
    if (ruta !== '/vapid-public-key' && ruta !== '/suscripcion') throw noEncontrado();
    // Darse de baja se permite siempre: la app lo hace al apagarse la PWA.
    if (req.method !== 'DELETE' && !(await ctx.servicios.pwa.estado()).activa) throw noEncontrado();
    if (req.method === 'POST' && !destinoValido(req.body?.endpoint)) throw errorValidacion({ endpoint: 'Destino no permitido' });
    next();
  });
  const sub = express.Router();
  sub.use(guardia, ctx.notificaciones.router);
  router.use('/mi/push', ctx.auth.requerido, sub);

  async function avisar(texto, { pedido_id, codigo }) {
    const estado = await ctx.servicios.pwa.estado();
    if (!estado.activa) return;
    const pedido = await ctx.knex('tienda_pedidos').where({ id: pedido_id }).first('usuario_id');
    if (!pedido || pedido.usuario_id === null) return;
    const { fallidos } = await ctx.notificaciones.enviarPushAUsuario(pedido.usuario_id, {
      titulo: estado.nombre, mensaje: `Tu pedido ${codigo} ${texto}`,
    });
    if (fallidos > 0) ctx.logger.warn(`[tienda] push: ${fallidos} envíos fallidos del pedido ${codigo}`);
  }

  for (const [evento, texto] of Object.entries(AVISOS)) {
    // Sin esperar el envío: no demora la respuesta que emitió el evento.
    ctx.eventos.en(evento, (datos) => {
      avisar(texto, datos).catch((error) => ctx.logger.error(`[tienda] push de ${evento}:`, error));
    });
  }
}
