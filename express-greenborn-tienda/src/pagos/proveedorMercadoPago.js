/**
 * Mercado Pago, API de Orders (Checkout Pro). El estado de un pago sale solo de
 * `getOrder`; el aviso del webhook nunca es fuente de verdad.
 */
import { createHash } from 'node:crypto';
import { aCentavos, aDecimal } from './importes.js';

// Medios con acreditación diferida: la reserva de stock vence antes.
const TIPOS_EXCLUIDOS = ['ticket', 'atm'];

const clave = (...partes) => `tienda-${createHash('sha256').update(partes.join('|')).digest('hex').slice(0, 48)}`;

const lista = (valor) => (Array.isArray(valor) ? valor : []);

function esUrl(valor) {
  return typeof valor === 'string' && URL.canParse(valor) && ['http:', 'https:'].includes(new URL(valor).protocol);
}

/**
 * Traduce una orden a una situación de la tienda:
 * `aprobado | reembolso_parcial | reembolsado | contracargo | rechazado | cancelado | vencido | pendiente`.
 */
export function interpretarOrden(pago, orden) {
  const { status, status_detail } = orden;
  const detalle = typeof status_detail === 'string' ? status_detail.slice(0, 100) : null;
  let situacion = 'pendiente';
  if (status === 'processed') situacion = status_detail === 'partially_refunded' ? 'reembolso_parcial' : 'aprobado';
  else if (status === 'refunded') situacion = 'reembolsado';
  else if (status === 'charged_back') situacion = 'contracargo';
  else if (status === 'failed') situacion = 'rechazado';
  else if (status === 'canceled') situacion = 'cancelado';
  else if (status === 'expired') situacion = 'vencido';

  const salida = { situacion, estado_detalle: detalle };
  if (!['aprobado', 'reembolso_parcial', 'reembolsado', 'contracargo'].includes(situacion)) return salida;

  if (typeof orden.currency !== 'string' || orden.currency === '') throw new Error('La orden no informa la moneda');
  const total = aCentavos(orden.total_amount);
  const pagos = lista(orden.transactions?.payments);
  let pagado = total;
  if (orden.total_paid_amount !== undefined) pagado = aCentavos(orden.total_paid_amount);
  // El total pagado puede superar al de la orden (interés de cuotas a cargo del comprador).
  salida.monto_cent = total === pago.monto_cent && pagado < total ? pagado : total;
  salida.moneda = orden.currency;
  const acreditado = pagos.find((p) => ['processed', 'refunded'].includes(p.status));
  salida.pago_externo_id = acreditado === undefined ? (pagos.length > 0 ? String(pagos[0].id) : null) : String(acreditado.id);

  if (situacion === 'reembolsado') salida.reembolsado_cent = pago.monto_cent;
  if (situacion === 'reembolso_parcial') {
    const devuelto = lista(orden.transactions?.refunds)
      .filter((r) => r.status === 'processed')
      .reduce((suma, r) => suma + aCentavos(r.amount), 0);
    if (devuelto === 0) throw new Error('La orden figura reembolsada en parte pero no detalla reembolsos');
    salida.reembolsado_cent = devuelto;
  }
  return salida;
}

export function crearProveedorMercadoPago(ctx) {
  const cliente = () => ctx.mercadoPago.cliente;
  const urlPedido = (pedido) => `${ctx.config.marca.urlPublica.replace(/\/+$/, '')}/pedido/${encodeURIComponent(pedido.codigo)}`;

  function cuerpoOrden(pedido, pago) {
    const monto = aDecimal(pago.monto_cent);
    const volver = urlPedido(pedido);
    const cuerpo = {
      type: 'online',
      processing_mode: 'manual', // valor que exige Checkout Pro
      total_amount: monto,
      external_reference: pago.referencia_externa,
      payer: { email: pedido.email },
      items: [{ title: `Pedido ${pedido.codigo}`, quantity: 1, unit_price: monto }],
      config: {
        online: { success_url: volver, failure_url: volver, pending_url: volver, auto_return: 'approved' },
        payment_method: { not_allowed_types: TIPOS_EXCLUIDOS },
      },
    };
    if (pago.vence_en !== null) {
      // Se calcula desde la creación del intento: reintentar manda el mismo cuerpo.
      const minutos = Math.ceil((Date.parse(pago.vence_en) - Date.parse(pago.creado_en)) / 60000);
      cuerpo.expiration_time = `PT${Math.max(1, minutos)}M`;
    }
    return cuerpo;
  }

  return {
    async iniciar(pedido, pago) {
      const orden = await cliente().crearOrden(cuerpoOrden(pedido, pago), clave(pago.clave_idempotencia, pago.referencia_externa));
      if (typeof orden?.id !== 'string' || !esUrl(orden.checkout_url)) throw new Error('Respuesta de Mercado Pago sin id o checkout_url');
      return { orden_externa_id: orden.id, url_pago: orden.checkout_url };
    },

    async consultar(pago) {
      const orden = await cliente().getOrder(pago.orden_externa_id);
      this.verificar(pago, orden);
      return orden;
    },

    /** La orden consultada debe ser la de este intento (y de esta cuenta, si se conoce). */
    verificar(pago, orden) {
      if (pago.orden_externa_id !== null && orden?.id !== pago.orden_externa_id) throw new Error('La orden consultada no es la pedida');
      if (orden?.external_reference !== pago.referencia_externa) throw new Error('La referencia de la orden no coincide con la del pago');
      const { userId } = ctx.mercadoPago;
      if (userId !== undefined && String(orden.user_id) !== String(userId)) throw new Error('La orden pertenece a otra cuenta');
    },

    async cancelar(pago) {
      await cliente().cancelarOrden(pago.orden_externa_id, clave('cancelar', pago.clave_idempotencia, pago.orden_externa_id));
    },

    async reembolsar(pago, { monto_cent, clave_idempotencia }) {
      const total = monto_cent === pago.monto_cent && pago.reembolsado_cent === 0;
      if (!total && pago.pago_externo_id === null) throw new Error('El pago no tiene transacción externa para un reembolso parcial');
      const datos = total ? null : { transactions: [{ id: pago.pago_externo_id, amount: aDecimal(monto_cent) }] };
      const orden = await cliente().reembolsarOrden(pago.orden_externa_id, datos, clave('reembolso', clave_idempotencia, pago.orden_externa_id));
      const reembolsos = lista(orden?.transactions?.refunds);
      const ultimo = reembolsos[reembolsos.length - 1];
      return { externo_id: ultimo === undefined ? null : String(ultimo.id) };
    },
  };
}
