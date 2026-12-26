import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno, mercadoPagoFalso } from './util/app.js';
import * as f from './util/fabricas.js';
import { API, carritoCon, claveNueva, comprar, medioEfectivo, medioTransferencia, pedidoPorCodigo, sinFacturacion, variante } from './compra/util.js';

const HORA = 3600000;
const DIA = 24 * HORA;

async function preparar(t, { config = sinFacturacion, cancelarFalla = false } = {}) {
  let adelanto = 0;
  const ordenes = new Map();
  const mp = mercadoPagoFalso({
    crearOrden: (cuerpo) => {
      const id = `ORD-${ordenes.size + 1}`;
      ordenes.set(id, { id, status: 'created', external_reference: cuerpo.external_reference, total_amount: cuerpo.total_amount, currency: 'ARS' });
      return { id, checkout_url: 'https://mp.example/pagar' };
    },
    getOrder: (id) => ({ ...ordenes.get(id) }),
    cancelarOrden: (id) => {
      if (cancelarFalla) throw new Error('sin red');
      ordenes.get(id).status = 'canceled';
      return ordenes.get(id);
    },
  });
  const e = await crearEntorno({ config, mercadoPago: mp, reloj: () => new Date(Date.now() + adelanto) });
  t.after(() => e.cerrar());
  const { variantes: [v] } = await f.crearProducto(e.knex, { variantes: [{ stock_fisico: 100 }] });
  await f.crearMedioPago(e.knex, { codigo: 'mp', proveedor: 'mercado_pago', nombre: 'Mercado Pago', ajuste_bp: 1000 });
  await medioTransferencia(e.knex, { ajuste_bp: -1000 });
  await medioEfectivo(e.knex);

  const pedir = async (medio_pago_codigo, total) => {
    const r = await comprar(e.app, await carritoCon(e.app, v.id), { medio_pago_codigo, total_esperado_cent: total });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const { token, pedido } = r.body.data;
    const ruta = `${API}/pedidos/${pedido.codigo}/medio-pago`;
    const cabeceras = { 'X-Pedido-Token': token };
    return {
      codigo: pedido.codigo,
      fila: () => pedidoPorCodigo(e.knex, pedido.codigo),
      cotizar: (codigo) => request(e.app).post(`${ruta}/cotizar`).set(cabeceras).send({ medio_pago_codigo: codigo }),
      cambiar: (codigo, total_esperado_cent) => request(e.app).post(ruta).set(cabeceras)
        .set('Idempotency-Key', claveNueva()).send({ medio_pago_codigo: codigo, total_esperado_cent }),
    };
  };
  /** La orden quedó pagada en Mercado Pago y llega el aviso. */
  const pagarOrden = async (id) => {
    const orden = ordenes.get(id);
    Object.assign(orden, { status: 'processed', total_paid_amount: orden.total_amount, transactions: { payments: [{ id: `P-${id}`, status: 'processed' }] } });
    await e.ctx.servicios.pagos.procesarNotificacion({ tipo: 'order', recursoId: id });
  };
  return { e, v, ordenes, pedir, pagarOrden, avanzar: (ms) => { adelanto = ms; } };
}

test('vista previa y cambio: recalcula total, líneas, estado, intento e historial', async (t) => {
  const { e, ordenes, pedir } = await preparar(t);
  const p = await pedir('mp', 110000);

  const vista = await p.cotizar('transferencia');
  assert.equal(vista.status, 200, JSON.stringify(vista.body));
  assert.equal(vista.body.data.total_cent, 90000);
  assert.equal(vista.body.data.total_actual_cent, 110000);
  assert.equal((await p.fila()).total_cent, 110000);

  const viejo = await p.cambiar('transferencia', 110000);
  assert.equal(viejo.status, 409);
  assert.equal(viejo.body.codigo, 'TOTAL_CAMBIO');
  assert.equal(ordenes.get('ORD-1').status, 'created');

  const r = await p.cambiar('transferencia', 90000);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.pedido.total_cent, 90000);
  assert.equal(r.body.data.pedido.ajuste_pago_cent, -10000);
  assert.equal(r.body.data.pedido.items[0].total_cent, 90000);
  assert.equal(ordenes.get('ORD-1').status, 'canceled');
  const fila = await p.fila();
  const pagos = await e.knex('tienda_pagos').where({ pedido_id: fila.id }).orderBy('intento');
  assert.deepEqual(pagos.map((x) => [x.proveedor, x.estado, x.monto_cent]), [['mercado_pago', 'cancelado', 110000], ['manual', 'pendiente', 90000]]);
  assert.ok(r.body.data.pedido.eventos.some((x) => x.tipo === 'medio_pago' && x.detalle.includes('Transferencia')));

  const efectivo = await p.cambiar('efectivo', 100000);
  assert.equal(efectivo.body.data.pedido.estado, 'a_confirmar');
  const otra = await p.cambiar('mp', 110000);
  assert.equal(otra.body.data.pedido.estado, 'pendiente_pago');
  assert.equal(otra.body.data.pago.url_pago, 'https://mp.example/pagar');
});

test('pago tardío sobre la orden anterior con otro importe: se registra y no confirma', async (t) => {
  const { e, v, pedir, pagarOrden } = await preparar(t, { cancelarFalla: true });
  const p = await pedir('mp', 110000);
  assert.equal((await p.cambiar('transferencia', 90000)).status, 200);
  await pagarOrden('ORD-1');
  const fila = await p.fila();
  assert.equal(fila.estado, 'en_revision');
  assert.equal(fila.estado_pago, 'aprobado');
  assert.equal(fila.total_cent, 90000);
  assert.match(fila.motivo_revision, /110000.*90000/);
  assert.equal((await variante(e.knex, v.id)).stock_fisico, 100);
  assert.equal((await p.cambiar('efectivo', 100000)).body.codigo, 'CAMBIO_MEDIO_NO_DISPONIBLE');
});

test('pago tardío sobre la orden anterior habiendo pasado a efectivo: queda para revisar', async (t) => {
  const { pedir, pagarOrden } = await preparar(t, { cancelarFalla: true });
  const p = await pedir('mp', 110000);
  assert.equal((await p.cambiar('efectivo', 100000)).status, 200);
  await pagarOrden('ORD-1');
  const fila = await p.fila();
  assert.equal(fila.estado, 'a_confirmar');
  assert.equal(fila.estado_pago, 'aprobado');
  assert.ok(fila.motivo_revision);
});

test('si ya está pagado en Mercado Pago no se cambia', async (t) => {
  const { ordenes, pedir } = await preparar(t);
  const p = await pedir('mp', 110000);
  Object.assign(ordenes.get('ORD-1'), { status: 'processed', transactions: { payments: [{ id: 'x', status: 'processed' }] } });
  const r = await p.cambiar('transferencia', 90000);
  assert.equal(r.status, 409);
  const fila = await p.fila();
  assert.equal(fila.estado, 'confirmado');
  assert.equal(fila.total_cent, 110000);
});

test('alternar medios no extiende la reserva sin límite', async (t) => {
  const { pedir, avanzar } = await preparar(t);
  const p = await pedir('mp', 110000);
  const alta = Date.parse((await p.fila()).creado_en);
  const plazo = async () => Date.parse((await p.fila()).reserva_vence_en);
  for (const dia of [0, 3, 6]) {
    avanzar(dia * DIA);
    assert.equal((await p.cambiar('efectivo', 100000)).status, 200);
    assert.ok(Math.abs(await plazo() - (alta + 7 * DIA)) < 60000);
    assert.equal((await p.cambiar('transferencia', 90000)).status, 200);
    assert.ok(await plazo() <= Date.now() + dia * DIA + HORA + 60000);
    assert.equal((await p.cambiar('efectivo', 100000)).status, 200);
  }
  avanzar(7 * DIA + HORA);
  assert.equal((await p.cambiar('mp', 110000)).body.codigo, 'RESERVA_VENCIDA');
});

test('acceso y estados: sin token 404; con comprobante informado no se cambia', async (t) => {
  const { e, pedir } = await preparar(t);
  const p = await pedir('transferencia', 90000);
  const ajeno = await request(e.app).post(`${API}/pedidos/${p.codigo}/medio-pago/cotizar`).send({ medio_pago_codigo: 'efectivo' });
  assert.equal(ajeno.status, 404);
  await e.ctx.servicios.pedidos.informarPago({ pedido_id: (await p.fila()).id });
  assert.equal((await p.cotizar('efectivo')).body.codigo, 'CAMBIO_MEDIO_NO_DISPONIBLE');
});

test('envío gratis por importe: se recalcula al cambiar de medio', async (t) => {
  const { e, v } = await preparar(t);
  const { metodo } = await f.crearEnvio(e.knex, { zona: { costo_cent: 5000, gratis_desde_cent: 100000 } });
  const cabeceras = await carritoCon(e.app, v.id);
  const envio = { metodo_codigo: metodo.codigo, codigo_postal: '7000', calle: 'a', numero: '1', localidad: 'b', provincia: 'c' };
  const r = await comprar(e.app, cabeceras, { medio_pago_codigo: 'mp', total_esperado_cent: 110000, envio });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const vista = await request(e.app).post(`${API}/pedidos/${r.body.data.pedido.codigo}/medio-pago/cotizar`)
    .set('X-Pedido-Token', r.body.data.token).send({ medio_pago_codigo: 'transferencia' });
  assert.equal(vista.body.data.envio_cent, 5000, JSON.stringify(vista.body));
  assert.equal(vista.body.data.total_cent, 95000);
});
