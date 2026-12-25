// Dueño: agente 4B. `router` se monta ANTES de express.json(): el cuerpo llega crudo.
// Ruta: POST /api/tienda/webhooks/mercadopago (solo si ctx.mercadoPago existe).
import { crearReceptorNotificaciones } from '@greenborn/express-greenborn-mercado-pago';

export function registrarWebhooks(router, ctx) {
  if (!ctx.mercadoPago) return;
  const receptor = crearReceptorNotificaciones({
    knex: ctx.knex,
    secreto: ctx.mercadoPago.secretoWebhook,
    logger: ctx.logger,
    procesar: (aviso) => ctx.servicios.pagos.procesarNotificacion(aviso),
  });
  router.use('/api/tienda/webhooks/mercadopago', receptor.router);
  ctx.receptorMp = receptor; // lo inician y detienen las tareas
}
