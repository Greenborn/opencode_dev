/** Vistas de un pedido para el comprador y para el panel. */
import { puedeTransicionar, transicionesDesde } from '../dominio/estados.js';
import { admiteCambioMedio } from '../servicios/cambioMedio.js';
import { soloTotales } from './comun.js';

const CAMPOS = ['codigo', 'estado', 'estado_pago', 'medio_pago_nombre', 'email', 'nombre', 'apellido', 'telefono',
  'cupon_codigo', 'notas_cliente', 'reserva_vence_en', 'confirmado_en', 'cancelado_en', 'creado_en'];
const CAMPOS_ITEM = ['producto_id', 'variante_id', 'sku', 'nombre', 'variante_texto', 'cantidad', 'precio_lista_cent',
  'precio_unitario_cent', 'descuento_cent', 'ajuste_cent', 'total_cent', 'iva_bp', 'iva_cent', 'promocion_nombre'];

const elegir = (fila, campos) => Object.fromEntries(campos.map((c) => [c, fila[c]]));
const sinPedido = ({ pedido_id, ...fila }) => fila;

async function partes(db, pedido) {
  const items = await db('tienda_pedido_items').where({ pedido_id: pedido.id }).orderBy('id');
  const entrega = await db('tienda_pedido_entrega').where({ pedido_id: pedido.id }).first();
  const facturacion = await db('tienda_pedido_facturacion').where({ pedido_id: pedido.id }).first();
  const medio = pedido.medio_pago_id === null ? null
    : await db('tienda_medios_pago').where({ id: pedido.medio_pago_id }).first('codigo', 'proveedor', 'instrucciones_md');
  return {
    items: items.map((i) => elegir(i, CAMPOS_ITEM)),
    entrega: entrega ? sinPedido(entrega) : null,
    facturacion: facturacion ? sinPedido(facturacion) : null,
    medio_pago: medio ? { codigo: medio.codigo, proveedor: medio.proveedor, instrucciones_md: medio.instrucciones_md } : null,
  };
}

export async function pedidoPublico(db, pedido) {
  const eventos = await db('tienda_pedido_eventos').where({ pedido_id: pedido.id, visible_cliente: true }).orderBy('id')
    .select('tipo', 'estado_nuevo', 'detalle', 'creado_en');
  return {
    ...elegir(pedido, CAMPOS),
    ...soloTotales(pedido),
    ...await partes(db, pedido),
    eventos,
    puede_cambiar_medio: admiteCambioMedio(pedido),
    puede_cancelar: puedeTransicionar(pedido.estado, 'cancelado', { actor: 'cliente' }),
  };
}

export async function pedidoAdmin(db, pedido) {
  const datos = await partes(db, pedido);
  const eventos = await db('tienda_pedido_eventos').where({ pedido_id: pedido.id }).orderBy('id');
  const pagos = await db('tienda_pagos').where({ pedido_id: pedido.id }).orderBy('intento')
    .select('id', 'proveedor', 'intento', 'estado', 'estado_detalle', 'monto_cent', 'reembolsado_cent', 'moneda',
      'orden_externa_id', 'pago_externo_id', 'comprobante_imagen_id', 'comprobante_archivo', 'aprobado_en', 'vence_en', 'creado_en');
  const { token_acceso_hash, ...fila } = pedido;
  return {
    ...fila,
    ...datos,
    eventos: eventos.map(sinPedido),
    // El nombre del archivo no sale del servidor: se descarga por la ruta del panel.
    pagos: pagos.map(({ comprobante_archivo, ...pago }) => ({ ...pago, comprobante_pdf: comprobante_archivo !== null })),
    transiciones: transicionesDesde(pedido.estado, { actor: 'admin', tipoEntrega: datos.entrega?.tipo }),
  };
}
