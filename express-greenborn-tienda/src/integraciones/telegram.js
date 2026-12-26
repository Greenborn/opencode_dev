/**
 * Aviso de pedidos al comercio por Telegram sobre `@greenborn/express-greenborn-telegram`.
 * El servicio de bots se inyecta (`crearServicioBots`): la tienda no depende del paquete
 * en ejecución. Nada de esto puede hacer fallar una operación y los mensajes solo llevan
 * códigos, importes y cantidades: nunca datos del comprador.
 */
import { formatear } from '../dominio/dinero.js';

/** Evento interno -> texto del aviso. */
const MENSAJES = {
  'pedido.creado': (d) => `Nuevo pedido ${d.codigo}`,
  'pedido.confirmado': (d, importe) => `Pedido confirmado ${d.codigo}: ${importe(d.total_cent, d.moneda)}, ${d.unidades} unidades`,
  'pedido.en_revision': (d) => `Pedido ${d.codigo} en revisión`,
  'pago.informado': (d) => `Pago informado en el pedido #${d.pedido_id}, falta verificarlo`,
  'pago.contracargo': (d) => `Contracargo en el pedido #${d.pedido_id}`,
};

export const EVENTOS_TELEGRAM = Object.freeze(Object.keys(MENSAJES));

export function crearAvisosTelegram({ bots, eventos = EVENTOS_TELEGRAM, urlPanel = null, locale = 'es-AR', logger = console } = {}) {
  if (['listar', 'obtenerPorId', 'enviar'].some((m) => typeof bots?.[m] !== 'function')) {
    throw new Error('crearAvisosTelegram: bots es obligatorio (servicio de crearServicioBots de express-greenborn-telegram)');
  }
  const desconocidos = eventos.filter((e) => !Object.hasOwn(MENSAJES, e));
  if (desconocidos.length > 0) throw new Error(`crearAvisosTelegram: eventos sin mensaje: ${desconocidos.join(', ')}`);

  const importe = (cent, moneda) => formatear(cent, { locale, moneda });

  function texto(evento, datos) {
    const lineas = [MENSAJES[evento](datos, importe)];
    if (urlPanel !== null) lineas.push(`${urlPanel.replace(/\/+$/, '')}/pedidos/${datos.pedido_id}`);
    return lineas.join('\n');
  }

  return {
    /**
     * Para `crearTienda({ alEvento })`. Envía a todos los bots activos; devuelve true si
     * llegó a alguno. Nunca lanza: los fallos se registran.
     */
    async alEvento(evento, datos) {
      if (!eventos.includes(evento)) return false;
      try {
        const mensaje = texto(evento, datos);
        let enviado = false;
        for (const { id, activo } of await bots.listar()) {
          if (!activo) continue;
          if (await bots.enviar(await bots.obtenerPorId(id), mensaje)) enviado = true;
          else logger.warn(`[tienda] el bot de Telegram ${id} no pudo enviar el aviso de ${evento}`);
        }
        return enviado;
      } catch (error) {
        logger.error(`[tienda] no se pudo avisar ${evento} por Telegram: ${error.message}`);
        return false;
      }
    },
  };
}
