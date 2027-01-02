import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { CAMPOS, ssoMock, crearKnex, crearTablaProductos, crearApp, loggerEspia } from './helpers/entorno.js';

const TODOS = 'productos.listar,productos.ver,productos.crear,productos.editar,productos.eliminar';
// Propios (owner 1) o públicos (activo 0, ids 2 y 5): el 3 es ajeno.
const filtroOr = (req, qb) => qb.where('owner_id', 1).orWhere('activo', 0);

let knex;
let logger;

beforeEach(async () => {
  knex = crearKnex();
  await crearTablaProductos(knex);
  logger = loggerEspia();
});

afterEach(async () => {
  await knex.destroy();
});

const app = (filtroBase, extra = {}) => crearApp({
  knex, sso: ssoMock(), recurso: 'productos', tabla: 'productos', campos: CAMPOS, logger, filtroBase, ...extra,
});
const filas = () => knex('productos').orderBy('id');

for (const [nombre, extra] of [['físico', {}], ['softDelete', { softDelete: { campo: 'activo', valor: 9 } }]]) {
  test(`filtroBase con OR: GET, PUT y DELETE (${nombre}) sobre un registro ajeno dan 404 sin cambios`, async () => {
    const a = app(filtroOr, extra);
    const antes = await filas();
    for (const pedido of [
      request(a).get('/api/productos/3'),
      request(a).put('/api/productos/3').send({ precio: 999 }),
      request(a).delete('/api/productos/3'),
    ]) {
      const res = await pedido.set('x-permisos', TODOS);
      assert.equal(res.status, 404);
    }
    assert.deepEqual(await filas(), antes);
  });
}

test('filtroBase con OR: la búsqueda filtra también las filas de la primera rama', async () => {
  const res = await request(app(filtroOr)).get('/api/productos/list?search=Alfa').set('x-permisos', TODOS);
  assert.deepEqual(res.body.data.rows.map((r) => r.nombre), ['Alfa']);
  assert.equal(res.body.data.totalRecords, 1);
});

test('filtroBase sin condiciones funciona; sin devolver el query builder da 500', async () => {
  const libre = await request(app((req, qb) => qb)).get('/api/productos/3').set('x-permisos', TODOS);
  assert.equal(libre.status, 200);
  const mal = await request(app(() => undefined)).get('/api/productos/3').set('x-permisos', TODOS);
  assert.equal(mal.status, 500);
});
