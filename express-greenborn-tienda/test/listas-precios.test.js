import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno } from './util/app.js';
import * as f from './util/fabricas.js';

test('panel: permisos, validación y borrado en cascada de listas de precios', async () => {
  const e = await crearEntorno();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const pedidos = await e.crearUsuario({ roles: ['TIENDA_PEDIDOS'] });
    const como = (u) => (metodo, ruta, body) => request(e.app)[metodo](`/api/tienda/admin${ruta}`).set(u.cabeceras).send(body);
    const api = como(admin);
    const sinPermiso = como(pedidos);

    for (const [metodo, ruta] of [['get', '/listas-precios'], ['post', '/listas-precios'], ['put', '/listas-precios/1'], ['delete', '/listas-precios/1']]) {
      assert.equal((await sinPermiso(metodo, ruta, { codigo: 'x', nombre: 'x' })).status, 403);
    }
    assert.equal((await api('post', '/listas-precios', { codigo: 'Con Espacios', nombre: 'x' })).status, 400);
    assert.equal((await api('post', '/listas-precios', { codigo: 'x', nombre: 'x', es_predeterminada: true, activa: false })).status, 400);
    assert.equal((await api('put', '/listas-precios/1', { es_predeterminada: false })).status, 400);
    assert.equal((await api('put', '/listas-precios/999', { nombre: 'x' })).status, 404);

    const lista = (await api('post', '/listas-precios', { codigo: 'mayorista', nombre: 'Mayorista' })).body.data;
    const p = await f.crearProducto(e.knex, { variantes: [{ precio_cent: 9000 }] });
    const variante_id = p.variantes[0].id;
    assert.equal((await api('put', `/precios/${variante_id}`, { lista_id: lista.id, precio_cent: 7000 })).status, 200);
    assert.equal((await api('get', `/precios?lista_id=${lista.id}`)).body.data.items[0].precio_cent, 7000);
    assert.equal((await api('get', '/precios')).body.data.items[0].precio_cent, 9000);

    assert.equal((await api('delete', `/listas-precios/${lista.id}`)).status, 200);
    assert.equal((await e.knex('tienda_precios').where({ lista_id: lista.id })).length, 0);
    assert.equal((await api('get', `/precios?lista_id=${lista.id}`)).status, 404);
  } finally {
    await e.cerrar();
  }
});
