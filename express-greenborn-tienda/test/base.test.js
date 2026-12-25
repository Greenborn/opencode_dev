import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createSsoAuth } from '@greenborn/express-greenborn-sso-back';
import { crearTienda, PERMISOS, ROLES } from '../src/index.js';
import { crearEntorno, crearKnex, migrar, configBase, mercadoPagoFalso, SILENCIO, SECRETO } from './util/app.js';
import * as f from './util/fabricas.js';

test('migra en base vacía y repetir no falla ni duplica', async () => {
  const knex = crearKnex();
  try {
    const [, aplicadas] = await migrar(knex);
    assert.equal(aplicadas.length, 12);
    const [, repetidas] = await migrar(knex);
    assert.deepEqual(repetidas, []);
    // Volver a ejecutar el alta de RBAC (p. ej. en una base que ya tenía las tablas) no duplica.
    const { up } = await import('../migrations/20270101000001_tienda_rbac.js');
    await up(knex);
    const contar = async (tabla) => Number((await knex(tabla).count({ n: '*' }))[0].n);
    assert.equal(await contar('permisos'), PERMISOS.length);
    assert.equal(await contar('roles'), ROLES.length);
    assert.equal(await contar('tienda_listas_precios'), 1);
    assert.equal((await knex('roles').where({ id: 3 }).first()).nombre, 'CLIENTE');
    assert.deepEqual(await knex.raw('PRAGMA foreign_key_check'), []);
  } finally {
    await knex.destroy();
  }
});

test('restricciones de la base', async () => {
  const e = await crearEntorno();
  try {
    const p = await f.crearProducto(e.knex);
    await assert.rejects(e.knex('tienda_variantes').where({ id: p.variantes[0].id }).update({ stock_reservado: -1 }), /CHECK/);
    const ahora = new Date().toISOString();
    await assert.rejects(e.knex('tienda_listas_precios').insert({ codigo: 'x', nombre: 'x', es_predeterminada: true, creado_en: ahora, actualizado_en: ahora }), /UNIQUE/);
    await assert.rejects(e.knex('tienda_carrito_items').insert({ carrito_id: 999, variante_id: p.variantes[0].id, cantidad: 1, creado_en: ahora, actualizado_en: ahora }), /FOREIGN KEY/);
  } finally {
    await e.cerrar();
  }
});

test('crearTienda exige sus dependencias y claves foráneas activas', async () => {
  const knex = crearKnex({ foreignKeys: false });
  const sso = createSsoAuth({ knex, rbac: true, rateLimit: false, logger: SILENCIO });
  const opciones = { knex, sso, secretoPedidos: SECRETO, config: configBase(), enviarEmail: async () => {}, logger: SILENCIO };
  try {
    assert.throws(() => crearTienda({ ...opciones, knex: undefined }), { codigo: 'CONFIG_INVALIDA' });
    assert.throws(() => crearTienda({ ...opciones, secretoPedidos: 'corto' }), { codigo: 'CONFIG_INVALIDA' });
    assert.throws(() => crearTienda({ ...opciones, sso: createSsoAuth({ knex, rateLimit: false, logger: SILENCIO }) }), { codigo: 'CONFIG_INVALIDA' });
    const tienda = crearTienda(opciones);
    await assert.rejects(tienda.listo, { codigo: 'CONFIG_INVALIDA' });
    tienda.cerrar();
  } finally {
    await knex.destroy();
  }
});

test('arranca en los tres modos y con Mercado Pago', async () => {
  for (const modo of ['online', 'whatsapp', 'catalogo']) {
    const e = await crearEntorno({ config: { venta: { modo } }, mercadoPago: mercadoPagoFalso() });
    await e.cerrar();
  }
});

test('todas las rutas del panel exigen sesión y permiso', async () => {
  const e = await crearEntorno();
  try {
    const cliente = await e.crearUsuario({ roles: ['CLIENTE'] });
    const deAdmin = e.tienda.rutas.filter((r) => r.grupo === 'admin');
    assert.ok(deAdmin.length >= 3);
    for (const { metodo, ruta } of deAdmin) {
      const url = `/api/tienda${ruta.replace(/:\w+/g, '1')}`;
      assert.equal((await request(e.app)[metodo](url)).status, 401, `${metodo} ${ruta}`);
      assert.equal((await request(e.app)[metodo](url).set(cliente.cabeceras)).status, 403, `${metodo} ${ruta}`);
    }
  } finally {
    await e.cerrar();
  }
});

test('ajuste de stock por API: permisos, validación, movimiento y auditoría', async () => {
  const e = await crearEntorno();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_CATALOGO'] });
    const pedidos = await e.crearUsuario({ roles: ['TIENDA_PEDIDOS'] });
    const { variantes: [v] } = await f.crearProducto(e.knex);
    const url = '/api/tienda/admin/stock/ajustes';

    assert.equal((await request(e.app).post(url).set(pedidos.cabeceras).send({})).status, 403);
    const invalido = await request(e.app).post(url).set(admin.cabeceras).send({ variante_id: v.id, cantidad: 1.5, extra: 1 });
    assert.equal(invalido.status, 400);
    assert.deepEqual(Object.keys(invalido.body.errors).sort(), ['cantidad', 'extra', 'motivo']);

    const bien = await request(e.app).post(url).set(admin.cabeceras).send({ variante_id: v.id, cantidad: 5, motivo: 'ingreso' });
    assert.equal(bien.status, 200);
    assert.deepEqual(bien.body, { status: true, data: { variante_id: v.id, stock_fisico: 15, stock_reservado: 0 } });
    assert.equal((await e.knex('tienda_auditoria')).length, 1);
    assert.ok(e.eventos.some((x) => x.evento === 'catalogo.cambiado'));

    const negativo = await request(e.app).post(url).set(admin.cabeceras).send({ variante_id: v.id, cantidad: -100, motivo: 'x' });
    assert.equal(negativo.body.codigo, 'STOCK_NEGATIVO');
    const lista = await request(e.app).get('/api/tienda/admin/stock?por_pagina=5').set(admin.cabeceras);
    assert.equal(lista.body.data.total, 1);
    assert.equal((await request(e.app).get('/api/tienda/no-existe')).body.codigo, 'NO_ENCONTRADO');
  } finally {
    await e.cerrar();
  }
});

test('reservar, liberar y consumir son atómicos e idempotentes', async () => {
  const e = await crearEntorno();
  try {
    const { stock } = e.tienda.servicios;
    const { variantes: [a] } = await f.crearProducto(e.knex, { variantes: [{ stock_fisico: 5 }] });
    const { variantes: [b] } = await f.crearProducto(e.knex, { variantes: [{ stock_fisico: 1 }] });
    const leer = (id) => e.knex('tienda_variantes').where({ id }).first('stock_fisico', 'stock_reservado');

    await assert.rejects(stock.reservar({ pedido_id: 1, items: [{ variante_id: a.id, cantidad: 2 }, { variante_id: b.id, cantidad: 2 }] }), { codigo: 'SIN_STOCK' });
    assert.equal((await leer(a.id)).stock_reservado, 0);

    await stock.reservar({ pedido_id: 1, items: [{ variante_id: a.id, cantidad: 2 }] });
    await stock.reservar({ pedido_id: 1, items: [{ variante_id: a.id, cantidad: 2 }] });
    assert.equal((await leer(a.id)).stock_reservado, 2);
    await stock.consumir({ pedido_id: 1 });
    await stock.consumir({ pedido_id: 1 });
    await stock.liberar({ pedido_id: 1 });
    assert.deepEqual(await leer(a.id), { stock_fisico: 3, stock_reservado: 0 });

    await stock.reservar({ pedido_id: 2, items: [{ variante_id: a.id, cantidad: 3 }] });
    await stock.liberar({ pedido_id: 2 });
    assert.deepEqual(await leer(a.id), { stock_fisico: 3, stock_reservado: 0 });

    const resultados = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => stock.reservar({ pedido_id: 100 + i, items: [{ variante_id: b.id, cantidad: 1 }] })));
    assert.equal(resultados.filter((r) => r.status === 'fulfilled').length, 1);

    const { variantes: [libre] } = await f.crearProducto(e.knex, { controla_stock: false, variantes: [{ stock_fisico: 0 }] });
    await stock.reservar({ pedido_id: 3, items: [{ variante_id: libre.id, cantidad: 9 }] });
    assert.equal((await leer(libre.id)).stock_reservado, 0);
  } finally {
    await e.cerrar();
  }
});

test('las tareas se pueden ejecutar y detener', async () => {
  const e = await crearEntorno();
  try {
    await e.tienda.tareas.ejecutar('purgar');
    e.tienda.tareas.iniciar();
  } finally {
    await e.cerrar();
  }
});
