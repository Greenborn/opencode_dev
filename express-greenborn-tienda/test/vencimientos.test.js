import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno, mercadoPagoFalso } from './util/app.js';
import * as f from './util/fabricas.js';
import { API, carritoCon, comprar, medioEfectivo, medioTransferencia, pedidoPorCodigo, sinFacturacion, variante } from './compra/util.js';

const HORA = 3600000;
const DIA = 24 * HORA;

async function preparar(t, opciones = {}) {
  let adelanto = 0;
  const e = await crearEntorno({ config: sinFacturacion, reloj: () => new Date(Date.now() + adelanto), ...opciones });
  t.after(() => e.cerrar());
  const { variantes: [v] } = await f.crearProducto(e.knex, { variantes: [{ stock_fisico: 1000 }] });
  await medioEfectivo(e.knex);
  await medioTransferencia(e.knex);
  const pedir = async (medio_pago_codigo, cantidad = 1) => {
    const r = await comprar(e.app, await carritoCon(e.app, v.id, cantidad), { medio_pago_codigo, total_esperado_cent: cantidad * 100000 });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return pedidoPorCodigo(e.knex, r.body.data.pedido.codigo);
  };
  return {
    e, v, pedir,
    pedidos: e.ctx.servicios.pedidos,
    avanzar: (ms) => { adelanto = ms; },
    estado: async (p) => (await e.ctx.servicios.pedidos.obtener({ id: p.id })).estado,
    avisos: () => e.knex('tienda_avisos').where({ evento: 'pedido.por_vencer' }),
  };
}

test('efectivo: vence a los 7 días, avisa antes al comercio y libera el stock', async (t) => {
  const { e, v, pedir, pedidos, avanzar, estado, avisos } = await preparar(t);
  const p = await pedir('efectivo', 3);
  assert.ok(Math.abs(Date.parse(p.reserva_vence_en) - Date.now() - 7 * DIA) < HORA);

  avanzar(4 * DIA);
  await pedidos.expirarVencidos();
  assert.equal((await avisos()).length, 0);
  avanzar(6 * DIA);
  await pedidos.expirarVencidos();
  await pedidos.expirarVencidos();
  assert.deepEqual((await avisos()).map((a) => a.destino), ['ventas@tienda.example']);

  avanzar(7 * DIA + HORA);
  assert.deepEqual(await pedidos.expirarVencidos(), { expirados: 1 });
  assert.equal(await estado(p), 'expirado');
  assert.equal((await variante(e.knex, v.id)).stock_reservado, 0);
});

test('comprobante sin revisar: amplía el plazo a 14 días, avisa y después vence', async (t) => {
  const { pedir, pedidos, avanzar, estado, avisos } = await preparar(t);
  const p = await pedir('transferencia');
  await pedidos.informarPago({ pedido_id: p.id });
  avanzar(8 * DIA);
  assert.deepEqual(await pedidos.expirarVencidos(), { expirados: 0 });
  avanzar(13 * DIA);
  await pedidos.expirarVencidos();
  assert.equal((await avisos()).length, 1);
  assert.equal(await estado(p), 'pendiente_pago');
  avanzar(14 * DIA + HORA);
  assert.deepEqual(await pedidos.expirarVencidos(), { expirados: 1 });
  assert.equal(await estado(p), 'expirado');
});

test('pedidos anteriores sin plazo reciben uno completo en vez de vencer de golpe', async (t) => {
  const { e, pedidos, avanzar, estado } = await preparar(t);
  const viejo = new Date(Date.now() - 90 * DIA).toISOString();
  const efectivo = await f.crearPedido(e.knex, { estado: 'a_confirmar', reserva_vence_en: null, creado_en: viejo });
  const informado = await f.crearPedido(e.knex, { estado_pago: 'informado', reserva_vence_en: viejo, creado_en: viejo });
  assert.deepEqual(await pedidos.expirarVencidos(), { expirados: 0 });
  assert.equal(await estado(efectivo), 'a_confirmar');
  assert.equal(await estado(informado), 'pendiente_pago');
  assert.ok((await pedidos.obtener({ id: efectivo.id })).reserva_vence_en > new Date(Date.now() + 6 * DIA).toISOString());
  assert.ok((await pedidos.obtener({ id: informado.id })).reserva_vence_en > new Date(Date.now() + 13 * DIA).toISOString());
  avanzar(15 * DIA);
  assert.deepEqual(await pedidos.expirarVencidos(), { expirados: 2 });
});

test('plazos y tope de unidades se cambian desde el panel', async (t) => {
  const { e, v, pedir } = await preparar(t);
  const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
  const guardar = (clave, valor) => request(e.app).put(`${API}/admin/configuracion/${clave}`).set(admin.cabeceras).send({ valor });
  assert.equal((await guardar('venta.maximoUnidadesPedido', 2)).status, 200);
  assert.equal((await guardar('venta.reservaAConfirmarHoras', 24)).status, 200);
  const r = await comprar(e.app, await carritoCon(e.app, v.id, 3), { medio_pago_codigo: 'efectivo', total_esperado_cent: 300000 });
  assert.equal(r.body.codigo, 'MAXIMO_UNIDADES', JSON.stringify(r.body));
  assert.equal((await variante(e.knex, v.id)).stock_reservado, 0);
  const p = await pedir('efectivo', 2);
  assert.ok(Date.parse(p.reserva_vence_en) - Date.now() <= DIA);
});

/** Pedido confirmado o anulado con una orden de Mercado Pago cuyo aviso nunca llegó. */
async function conOrden(t) {
  const ordenes = new Map();
  const mercadoPago = mercadoPagoFalso({ getOrder: (id) => structuredClone(ordenes.get(id)) });
  const entorno = await preparar(t, { mercadoPago });
  const { e, v } = entorno;
  const medio = await f.crearMedioPago(e.knex, { codigo: 'mp', proveedor: 'mercado_pago' });
  async function preparado(n, pedido = {}) {
    const p = await f.crearPedido(e.knex, { medio_pago_id: medio.id, ...pedido });
    await f.insertar(e.knex, 'tienda_pedido_items', {
      pedido_id: p.id, variante_id: v.id, sku: v.sku, nombre: 'x', cantidad: 1, precio_lista_cent: 100000,
      precio_unitario_cent: 100000, total_cent: 100000, iva_bp: 2100, iva_cent: 0,
    });
    const ahora = new Date().toISOString();
    const pago = await f.insertar(e.knex, 'tienda_pagos', {
      pedido_id: p.id, proveedor: 'mercado_pago', intento: 1, clave_idempotencia: `k${n}`, referencia_externa: `${p.codigo}-1`,
      orden_externa_id: `ORD${n}`, estado: 'pendiente', monto_cent: 100000, moneda: 'ARS', creado_en: ahora, actualizado_en: ahora,
    });
    const orden = (datos) => ordenes.set(`ORD${n}`, {
      id: `ORD${n}`, external_reference: pago.referencia_externa, status: 'processed', status_detail: 'accredited',
      currency: 'ARS', total_amount: '1000.00', total_paid_amount: '1000.00', transactions: { payments: [{ id: 'P1', status: 'processed' }] }, ...datos,
    });
    return { p, pago, orden };
  }
  return { ...entorno, mercadoPago, preparado };
}

test('la conciliación detecta un pago sobre un pedido cancelado y un contracargo, sin repetir consultas', async (t) => {
  const { e, mercadoPago, preparado, estado, avanzar } = await conOrden(t);
  const anulado = await preparado(1, { estado: 'cancelado', stock_estado: 'liberado' });
  anulado.orden({});
  await e.tienda.tareas.ejecutar('conciliarPagos');
  assert.equal(await estado(anulado.p), 'en_revision');
  const consultas = () => mercadoPago.llamadas.filter((l) => l.nombre === 'getOrder').length;
  await e.tienda.tareas.ejecutar('conciliarPagos');
  assert.equal(consultas(), 1);

  anulado.orden({ status: 'charged_back' });
  avanzar(7 * HORA);
  await e.tienda.tareas.ejecutar('conciliarPagos');
  assert.equal((await e.ctx.servicios.pedidos.obtener({ id: anulado.p.id })).estado_pago, 'contracargo');

  avanzar(40 * DIA);
  await e.tienda.tareas.ejecutar('conciliarPagos');
  assert.equal(consultas(), 2);
});

test('"Consultar a Mercado Pago" registra un reembolso hecho fuera y exige permiso', async (t) => {
  const { e, preparado } = await conOrden(t);
  const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
  const cliente = await e.crearUsuario({ roles: ['CLIENTE'] });
  const s = await preparado(2);
  const consultar = (u) => request(e.app).post(`${API}/admin/pedidos/${s.p.id}/consultar-pago`).set(u.cabeceras);
  s.orden({});
  await e.ctx.servicios.stock.reservar({ pedido_id: s.p.id, items: [{ variante_id: (await e.knex('tienda_pedido_items').where({ pedido_id: s.p.id }).first()).variante_id, cantidad: 1 }] });
  assert.equal((await consultar(cliente)).status, 403);
  assert.equal((await consultar(admin)).status, 200);
  s.orden({ status: 'refunded', status_detail: 'refunded' });
  assert.equal((await consultar(admin)).status, 200);
  assert.equal((await consultar(admin)).status, 200);
  const pedido = await e.ctx.servicios.pedidos.obtener({ id: s.p.id });
  assert.equal(pedido.estado, 'confirmado');
  assert.equal(pedido.estado_pago, 'reembolsado');
});
