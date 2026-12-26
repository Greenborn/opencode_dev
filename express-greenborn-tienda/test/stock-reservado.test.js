/** Un ajuste no puede dejar el stock físico por debajo de lo reservado. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno } from './util/app.js';
import * as f from './util/fabricas.js';

async function conReserva(fn, producto = {}) {
  const e = await crearEntorno();
  try {
    const { variantes: [v] } = await f.crearProducto(e.knex, { ...producto, variantes: [{ sku: 'SKU-R', stock_fisico: 10, precio_cent: 1000 }] });
    const pedido = await f.crearPedido(e.knex);
    const { stock } = e.tienda.servicios;
    await stock.reservar({ pedido_id: pedido.id, items: [{ variante_id: v.id, cantidad: 4 }] });
    const leer = () => e.knex('tienda_variantes').where({ id: v.id }).first('stock_fisico', 'stock_reservado');
    await fn({ e, v, pedido, stock, leer });
  } finally {
    await e.cerrar();
  }
}

test('ajuste por debajo de lo reservado: 409 con los pedidos afectados y sin cambios', () => conReserva(async ({ e, v, pedido, leer }) => {
  const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
  for (const cambio of [{ nuevo_fisico: 3 }, { cantidad: -7 }, { cantidad: -11 }]) {
    const r = await request(e.app).post('/api/tienda/admin/stock/ajustes').set(admin.cabeceras)
      .send({ variante_id: v.id, motivo: 'recuento', ...cambio });
    assert.equal(r.status, 409, JSON.stringify(r.body));
    assert.equal(r.body.codigo, 'STOCK_RESERVADO');
    assert.ok(r.body.message.includes(`${pedido.codigo} (4)`), r.body.message);
    assert.deepEqual(r.body.data, { stock_reservado: 4, pedidos: [{ pedido_id: pedido.id, codigo: pedido.codigo, cantidad: 4 }] });
  }
  assert.deepEqual(await leer(), { stock_fisico: 10, stock_reservado: 4 });
}));

test('bajar hasta lo reservado y sumar se permiten', () => conReserva(async ({ v, stock, leer }) => {
  await stock.ajustar({ variante_id: v.id, nuevo_fisico: 4 });
  await stock.ajustar({ variante_id: v.id, cantidad: 2 });
  assert.deepEqual(await leer(), { stock_fisico: 6, stock_reservado: 4 });
}));

test('con permite_sin_stock el físico puede quedar por debajo de lo reservado', () => conReserva(async ({ v, stock, leer }) => {
  await stock.ajustar({ variante_id: v.id, nuevo_fisico: 1 });
  assert.equal((await leer()).stock_fisico, 1);
}, { permite_sin_stock: true }));

test('importación CSV: el rechazo se informa en la fila', () => conReserva(async ({ e, pedido, leer }) => {
  const { detalle, resumen } = await e.tienda.servicios.importacion.previsualizar({ csv: 'sku,stock\nSKU-R,2' });
  assert.equal(resumen.errores, 1);
  assert.equal(detalle[0].fila, 2);
  assert.ok(detalle[0].errores[''].includes(`${pedido.codigo} (4)`), JSON.stringify(detalle[0].errores));
  assert.deepEqual(await leer(), { stock_fisico: 10, stock_reservado: 4 });
}));
