import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno, mercadoPagoFalso } from './util/app.js';
import { depurarError } from '../src/servicios/avisosFallidos.js';

const API = '/api/tienda/admin/avisos';

test('depurarError oculta emails, tokens y parámetros', () => {
  const salida = depurarError('550 juan@example.com Authorization: Bearer abc.def password=hunter2 https://x.test/a?token=1 APP_USR-1234567890-abcdefghij-klmnop smtp://u:p@host');
  for (const secreto of ['juan@', 'abc.def', 'hunter2', 'token=1', 'APP_USR-1234567890', 'u:p@']) {
    assert.ok(!salida.includes(secreto), `${secreto} en ${salida}`);
  }
  assert.equal(depurarError(null), null);
});

test('emails fallidos: listado, permisos y reintento sin duplicar', async () => {
  const e = await crearEntorno();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const otro = await e.crearUsuario({ roles: ['TIENDA_PEDIDOS'] });
    const ahora = new Date().toISOString();
    const alta = async (estado) => (await e.knex('tienda_avisos').insert({
      evento: 'pedido.creado', destino: 'comprador@example.com', estado, intentos: 6, ultimo_error: 'rechazado comprador@example.com',
      datos_json: JSON.stringify({ codigo: 'P-1', total_cent: 100, moneda: 'ARS', para: 'cliente' }), creado_en: ahora, actualizado_en: ahora,
    }).returning('id'))[0].id;
    const a = await alta('fallido');
    const b = await alta('fallido');
    const enviado = await alta('enviado');

    assert.equal((await request(e.app).get(`${API}?tipo=email`).set(otro.cabeceras)).status, 403);
    assert.equal((await request(e.app).post(`${API}/reintentar`).set(otro.cabeceras).send({ tipo: 'email', ids: [a] })).status, 403);

    const lista = await request(e.app).get(`${API}?tipo=email&por_pagina=1`).set(admin.cabeceras);
    assert.equal(lista.status, 200, JSON.stringify(lista.body));
    assert.equal(lista.body.data.total, 2);
    assert.equal(lista.body.data.items[0].referencia, 'P-1');
    assert.ok(!JSON.stringify(lista.body).includes('comprador@'));

    const enviar = () => request(e.app).post(`${API}/reintentar`).set(admin.cabeceras).send({ tipo: 'email', ids: [a, b, enviado] });
    assert.deepEqual((await enviar()).body.data, { reintentados: [a, b], omitidos: [enviado] });
    assert.deepEqual((await enviar()).body.data, { reintentados: [], omitidos: [a, b, enviado] });
    await e.tienda.tareas.ejecutar('procesarBandeja');
    await e.tienda.tareas.ejecutar('procesarBandeja');
    assert.equal(e.emails.length, 2);
    assert.equal((await e.knex('tienda_auditoria').where({ recurso: 'avisos' })).length, 1);

    const mp = await request(e.app).post(`${API}/reintentar`).set(admin.cabeceras).send({ tipo: 'mercado_pago', ids: [1] });
    assert.equal(mp.status, 409);
  } finally {
    await e.cerrar();
  }
});

test('notificaciones de Mercado Pago fallidas: vuelven a la cola una sola vez', async () => {
  const e = await crearEntorno({ mercadoPago: mercadoPagoFalso() });
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const [{ id }] = await e.knex('mp_notificaciones').insert({
      clave: 'k1', tipo: 'order', accion: 'order.processed', recurso_id: 'ORD-9', cuerpo_json: '{"secreto":"no-mostrar"}',
      estado: 'fallida', intentos: 8, ultimo_error: 'HTTP 500', recibida_en: Date.now(),
    }).returning('id');
    const lista = await request(e.app).get(`${API}?tipo=mercado_pago`).set(admin.cabeceras);
    assert.equal(lista.status, 200, JSON.stringify(lista.body));
    assert.equal(lista.body.data.items[0].referencia, 'ORD-9');
    assert.ok(!JSON.stringify(lista.body).includes('no-mostrar'));

    const reintentar = () => request(e.app).post(`${API}/reintentar`).set(admin.cabeceras).send({ tipo: 'mercado_pago', ids: [id] });
    assert.deepEqual((await reintentar()).body.data.reintentados, [id]);
    assert.deepEqual((await reintentar()).body.data.omitidos, [id]);
    const fila = await e.knex('mp_notificaciones').where({ id }).first();
    assert.equal(fila.estado, 'pendiente');
    assert.equal(fila.intentos, 0);
  } finally {
    await e.cerrar();
  }
});
