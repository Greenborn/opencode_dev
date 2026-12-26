/**
 * Bus de eventos de la tienda. Se emite SIEMPRE después de confirmar la
 * transacción. Un oyente que falla se registra y no afecta a la operación.
 */
export const EVENTOS = Object.freeze([
  'pedido.creado', 'pedido.confirmado', 'pedido.en_preparacion', 'pedido.enviado',
  'pedido.listo_para_retirar', 'pedido.entregado', 'pedido.cancelado', 'pedido.expirado',
  'pedido.en_revision', 'pedido.por_vencer', 'pago.informado', 'pago.aprobado', 'pago.rechazado',
  'pago.reembolsado', 'pago.contracargo', 'cuenta.registrada', 'cuenta.verificada',
  'solicitud.creada', 'solicitud.arco', 'solicitud.arrepentimiento', 'solicitud.cambiada', 'catalogo.cambiado', 'precios.cambiados', 'configuracion.cambiada',
  'categoria.creada', 'categoria.actualizada', 'producto.creado', 'producto.actualizado',
  'precio.modificado', 'precios.lote_aplicado', 'precios.lote_revertido', 'importacion.aplicada', 'contenidos.cambiado',
]);

export function crearBusEventos({ alEvento, logger }) {
  const oyentes = new Map();
  const exigir = (evento) => {
    if (!EVENTOS.includes(evento)) throw new Error(`[tienda] evento desconocido: ${evento}`);
  };
  async function llamar(evento, fn) {
    try {
      await fn();
    } catch (error) {
      logger.error(`[tienda] falló un oyente del evento ${evento}:`, error);
    }
  }
  return {
    en(evento, fn) {
      exigir(evento);
      oyentes.set(evento, [...(oyentes.get(evento) ?? []), fn]);
    },
    async emitir(evento, datos = {}) {
      exigir(evento);
      for (const fn of oyentes.get(evento) ?? []) await llamar(evento, () => fn(datos));
      // `alEvento` es del proyecto (Telegram, SGI, push): no se espera para no demorar la respuesta.
      if (alEvento) llamar(evento, () => alEvento(evento, datos));
    },
  };
}
