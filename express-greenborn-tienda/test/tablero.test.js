import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno } from './util/app.js';
import * as f from './util/fabricas.js';

const API = '/api/tienda';

test('tablero: las ventas son cobros netos de reembolsos', async () => {
  const e = await crearEntorno();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const ahora = new Date().toISOString();
    let n = 0;
    const venta = async ({ pago, reembolsado = 0, pedido = 'confirmado' }) => {
      const id = await f.crearPedido(e.knex, { estado: pedido, confirmado_en: ahora });
      const pedido_id = typeof id === 'object' ? id.id : id;
      n += 1;
      await e.knex('tienda_pagos').insert({
        pedido_id, proveedor: 'manual', intento: 1, clave_idempotencia: `tablero-${n}`, estado: pago, monto_cent: 100000,
        reembolsado_cent: reembolsado, moneda: 'ARS', aprobado_en: pago === 'pendiente' ? null : ahora, creado_en: ahora, actualizado_en: ahora,
      });
    };
    await venta({ pago: 'aprobado' });
    await venta({ pago: 'reembolso_parcial', reembolsado: 30000 });
    await venta({ pago: 'reembolsado', reembolsado: 100000 });
    await venta({ pago: 'contracargo' });
    await venta({ pago: 'pendiente' }); // confirmado sin cobro
    await venta({ pago: 'aprobado', pedido: 'cancelado' });

    const r = await request(e.app).get(`${API}/admin/tablero`).set(admin.cabeceras);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(r.body.data.ventas.ultimas_24h, { cantidad: 2, total_cent: 170000 });
  } finally {
    await e.cerrar();
  }
});

test('límite de uso: carritos y cotizaciones responden 429 al superarlo', async () => {
  const limites = { carrito: { maximo: 1 }, cotizacion: { maximo: 1 }, cotizacionEnvio: { maximo: 1 } };
  const e = await crearEntorno({ config: { limites } });
  try {
    for (const ruta of ['/carrito', '/checkout/cotizar', '/envios/cotizar']) {
      const cuerpo = ruta === '/envios/cotizar' ? { codigo_postal: '7000' } : {};
      const primera = await request(e.app).post(`${API}${ruta}`).send(cuerpo);
      assert.notEqual(primera.status, 429, ruta);
      const segunda = await request(e.app).post(`${API}${ruta}`).send(cuerpo);
      assert.equal(segunda.status, 429, ruta);
      assert.equal(segunda.body.codigo, 'DEMASIADAS_PETICIONES');
      assert.ok(Number(segunda.headers['retry-after']) > 0);
    }
  } finally {
    await e.cerrar();
  }
});
