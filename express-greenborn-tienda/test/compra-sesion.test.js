import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno } from './util/app.js';
import * as f from './util/fabricas.js';

test('la query acepta unique_id (sesión de Google) en rutas propias y ABM, y sigue rechazando otras claves', async () => {
  const e = await crearEntorno();
  try {
    await f.crearProducto(e.knex);
    const cliente = await e.crearUsuario({ roles: ['CLIENTE'] });
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const casos = [
      ['/productos', {}], ['/carrito', cliente.cabeceras], ['/mi/pedidos', cliente.cabeceras],
      ['/admin/pedidos', admin.cabeceras], ['/admin/productos', admin.cabeceras], ['/admin/stock', admin.cabeceras],
      ['/admin/clientes', admin.cabeceras], ['/admin/marcas/list', admin.cabeceras], ['/admin/categorias/list', admin.cabeceras],
    ];
    for (const [ruta, cabeceras] of casos) {
      const r = await request(e.app).get(`/api/tienda${ruta}?unique_id=abc123`).set(cabeceras);
      assert.equal(r.status, 200, `${ruta}: ${JSON.stringify(r.body)}`);
    }
    const otra = await request(e.app).get('/api/tienda/mi/pedidos?unique_id=a&otra=1').set(cliente.cabeceras);
    assert.equal(otra.status, 400);
    assert.deepEqual(Object.keys(otra.body.errors), ['otra']);
  } finally {
    await e.cerrar();
  }
});
