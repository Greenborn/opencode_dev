// Dueño: agente 4C. Firmas y contrato en CONTRATO.md.
import { avisaCliente, avisaComercio, redactar } from '../notificaciones/plantillas.js';
import { ahoraIso, sellar } from '../util/comun.js';

/** Espera antes de cada reintento; agotadas, el aviso queda `fallido`. */
const ESPERAS_MINUTOS = [1, 5, 30, 120, 360];
const POR_CICLO = 20;

export function crearServicioNotificaciones(ctx) {
  const db = (trx) => trx ?? ctx.knex;

  /** Guarda el aviso en la bandeja. Sin proveedor de email no se guarda nada. */
  async function encolar({ evento, destino, datos }, { trx } = {}) {
    if (!ctx.enviarEmail) return;
    await db(trx)('tienda_avisos').insert(sellar(ctx, {
      evento, destino, datos_json: JSON.stringify(datos), estado: 'pendiente', intentos: 0,
    }, { nuevo: true }));
  }

  /** Avisos de un evento de pedido, al comprador y al comercio según corresponda. */
  async function encolarPedido({ evento, pedido }, { trx } = {}) {
    const datos = { codigo: pedido.codigo, total_cent: pedido.total_cent, moneda: pedido.moneda };
    if (avisaCliente(evento)) await encolar({ evento, destino: pedido.email, datos: { ...datos, para: 'cliente' } }, { trx });
    if (avisaComercio(evento)) {
      await encolar({ evento, destino: ctx.config.marca.contacto.email, datos: { ...datos, para: 'comercio' } }, { trx });
    }
  }

  async function enviar(aviso) {
    const email = redactar(ctx, { evento: aviso.evento, datos: JSON.parse(aviso.datos_json) });
    await ctx.enviarEmail({ para: aviso.destino, ...email });
  }

  async function procesar() {
    if (!ctx.enviarEmail) return { enviados: 0, fallados: 0 };
    const pendientes = await ctx.knex('tienda_avisos')
      .where({ estado: 'pendiente' })
      .where((b) => b.whereNull('proximo_intento_en').orWhere('proximo_intento_en', '<=', ahoraIso(ctx)))
      .orderBy('id').limit(POR_CICLO);
    let enviados = 0;
    let fallados = 0;
    for (const aviso of pendientes) {
      const intentos = aviso.intentos + 1;
      try {
        await enviar(aviso);
        await ctx.knex('tienda_avisos').where({ id: aviso.id })
          .update(sellar(ctx, { estado: 'enviado', intentos, proximo_intento_en: null, ultimo_error: null }));
        enviados += 1;
      } catch (error) {
        fallados += 1;
        ctx.logger.error(`[tienda] no se pudo enviar el aviso ${aviso.id} (${aviso.evento}): ${error.message}`);
        const agotado = intentos > ESPERAS_MINUTOS.length;
        await ctx.knex('tienda_avisos').where({ id: aviso.id }).update(sellar(ctx, {
          estado: agotado ? 'fallido' : 'pendiente',
          intentos,
          proximo_intento_en: agotado ? null : new Date(ctx.reloj().getTime() + ESPERAS_MINUTOS[intentos - 1] * 60 * 1000).toISOString(),
          ultimo_error: String(error.message).slice(0, 500),
        }));
      }
    }
    return { enviados, fallados };
  }

  // Los eventos de pago y de solicitudes los emiten otros dominios, después del commit.
  for (const evento of ['pago.informado', 'pago.rechazado', 'pago.reembolsado', 'pago.contracargo']) {
    ctx.eventos.en(evento, async ({ pedido_id }) => {
      const pedido = await ctx.knex('tienda_pedidos').where({ id: pedido_id }).first();
      if (pedido) await encolarPedido({ evento, pedido });
    });
  }
  ctx.eventos.en('solicitud.creada', async ({ codigo, tipo }) => {
    await encolar({ evento: 'solicitud.creada', destino: ctx.config.marca.contacto.email, datos: { codigo, tipo } });
  });

  return { encolar, encolarPedido, procesar };
}
