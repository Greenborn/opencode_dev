import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { CAMPOS, ssoMock, crearKnex, crearTablaProductos, crearApp, loggerEspia } from './helpers/entorno.js';

const campos = CAMPOS.map((c) => (c.field === 'creado' ? { ...c, filterable: true, operadores: ['igual', 'distinto', 'en', 'rango', 'nulo'] } : c));
const VALORES = ['2026-01-31', '2026-01-31 00:00:00', '2026-01-31 23:59:59', '2026-02-01 00:00:00', '2025-12-31 12:00:00', null];

let knex;

beforeEach(async () => {
  knex = crearKnex();
  await crearTablaProductos(knex);
  await knex('productos').delete();
  await knex('productos').insert(VALORES.map((creado, i) => ({ id: i + 1, nombre: `p${i + 1}`, precio: i + 1, creado })));
});

afterEach(async () => {
  await knex.destroy();
});

async function ids(filtros) {
  const a = crearApp({ knex, sso: ssoMock(), recurso: 'productos', tabla: 'productos', campos, logger: loggerEspia() });
  const res = await request(a).get('/api/productos/list').query({ filters: JSON.stringify(filtros) }).set('x-permisos', 'productos.listar');
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.data.rows.map((r) => r.id);
}

test('un día sin hora abarca el día completo en igual, distinto, en y rango', async () => {
  assert.deepEqual(await ids({ creado: '2026-01-31' }), [1, 2, 3]);
  assert.deepEqual(await ids({ creado: { op: 'igual', valor: '2026-01-31' } }), [1, 2, 3]);
  assert.deepEqual(await ids({ creado: { op: 'distinto', valor: '2026-01-31' } }), [4, 5]);
  assert.deepEqual(await ids({ creado: { op: 'en', valor: ['2026-01-31', '2025-12-31'] } }), [1, 2, 3, 5]);
  assert.deepEqual(await ids({ creado: { op: 'en', valor: ['2026-02-01 00:00:00', '2025-12-31'] } }), [4, 5]);
  assert.deepEqual(await ids({ creado: { op: 'rango', hasta: '2026-01-31' } }), [1, 2, 3, 5]);
  assert.deepEqual(await ids({ creado: { op: 'rango', desde: '2026-01-31', hasta: '2026-01-31' } }), [1, 2, 3]);
});

test('fin de año, límite 9999-12-31 y combinación con otro filtro', async () => {
  assert.deepEqual(await ids({ creado: { op: 'rango', hasta: '2025-12-31' } }), [5]);
  assert.deepEqual(await ids({ creado: { op: 'rango', hasta: '9999-12-31' } }), [1, 2, 3, 4, 5]);
  assert.deepEqual(await ids({ creado: '2026-01-31', precio: { op: 'rango', desde: 2 } }), [2, 3]);
});

test('un valor con hora se compara sin cambios', async () => {
  assert.deepEqual(await ids({ creado: { op: 'rango', hasta: '2026-01-31 23:59:59.999999' } }), [1, 2, 3, 5]);
  assert.deepEqual(await ids({ creado: '2026-01-31 00:00:00' }), [2]);
});
