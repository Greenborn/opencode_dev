/** Utilidades compartidas por carrito, checkout y pedidos. */
import { ErrorTienda } from '../errores.js';

/** Identidad de quien compra: usuario con sesión o token de carrito de invitado. */
export function identidad(req) {
  const token = req.get('X-Carrito-Token');
  return { usuario_id: req.user ? req.user.id : null, token: token === undefined ? null : token };
}

/** Problema de cantidad (mínimo, máximo o múltiplo) de una variante, o `null`. */
export function motivoCantidad(variante, cantidad) {
  if (cantidad < variante.cantidad_minima) return `La cantidad mínima es ${variante.cantidad_minima}`;
  if (variante.cantidad_maxima !== null && cantidad > variante.cantidad_maxima) return `La cantidad máxima es ${variante.cantidad_maxima}`;
  if (cantidad % variante.multiplo !== 0) return `Se vende de a ${variante.multiplo}`;
  return null;
}

export const hayStock = (variante, cantidad) => !variante.controla_stock || variante.permite_sin_stock
  || variante.stock_fisico - variante.stock_reservado >= cantidad;

export function exigirCantidad(variante, cantidad) {
  const motivo = motivoCantidad(variante, cantidad);
  if (motivo) {
    throw new ErrorTienda('CANTIDAD_INVALIDA', motivo, { http: 409, errores: [{ variante_id: variante.variante_id, pedido: cantidad }] });
  }
}

/** El stock exacto no se publica: se informa qué variante no alcanza, no cuánto queda. */
export const sinStock = (faltantes) => new ErrorTienda('SIN_STOCK', 'No hay stock suficiente', {
  http: 409,
  errores: faltantes.map(({ variante_id, pedido }) => ({ variante_id, pedido })),
});

export const ocultaPrecios = (config, usuario_id) => config.venta.mostrarPrecios === 'registrados' && !usuario_id;

const TOTALES = ['moneda', 'subtotal_cent', 'descuento_promos_cent', 'descuento_cupon_cent', 'ajuste_pago_cent', 'envio_cent', 'total_cent', 'iva_cent', 'sin_impuestos_cent'];

export const soloTotales = (origen) => Object.fromEntries(TOTALES.map((c) => [c, origen[c]]));

/** Cotización sin datos internos (lista de precios, id de cupón, fila completa del medio). */
export function cotizacionPublica(c) {
  return {
    ...soloTotales(c),
    lineas: c.lineas,
    cupon: c.cupon ? { codigo: c.cupon.codigo, tipo: c.cupon.tipo } : null,
    medio_pago: c.medio_pago ? {
      codigo: c.medio_pago.codigo,
      proveedor: c.medio_pago.proveedor,
      nombre: c.medio_pago.nombre,
      ajuste_bp: c.medio_pago.ajuste_bp,
      texto_cuotas: c.medio_pago.texto_cuotas,
    } : null,
    envio: c.envio,
    avisos: c.avisos,
  };
}
