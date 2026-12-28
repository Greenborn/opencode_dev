import { test } from 'node:test';
import assert from 'node:assert/strict';
import { iniciarServidor } from '../src/index.js';
import { agregarCpu } from '../src/metricas.js';

const apiKey = 'k'.repeat(40);

async function levantar(t, opciones = {}) {
  const server = await iniciarServidor({ apiKey, port: 0, ...opciones });
  server.address().port;
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  return (ruta, key = apiKey) => fetch(base + ruta, { headers: key ? { 'x-api-key': key } : {} });
}

test('exige API_KEY suficientemente larga', () => {
  assert.throws(() => iniciarServidor({ apiKey: 'corta', port: 0 }));
});

test('expone métricas, procesos y disco', async (t) => {
  const get = await levantar(t);
  const metricas = (await (await get('/v1/metricas')).json()).data;
  assert.ok(metricas.ram.total > 0);
  assert.ok(metricas.ram.procesos.length > 0);
  assert.ok('contadores' in metricas.red);
  for (const orden of ['cpu', 'ram']) {
    assert.ok((await (await get(`/v1/procesos?orden=${orden}`)).json()).data.procesos.length > 0);
  }
  assert.ok((await (await get('/v1/disco')).json()).data.filesystems.length > 0);
  const lineas = (await (await get(`/v1/disco/directorio?ruta=${new URL('../src', import.meta.url).pathname}`)).text()).trim().split('\n').map(JSON.parse);
  assert.equal(lineas.at(-1).fin, true);
  assert.ok(lineas.some((l) => l.hijo?.nombre === 'app.js'));
  assert.equal((await get('/v1/disco/directorio?ruta=../etc')).status, 400);
});

test('bloquea la IP tras repetidos pedidos sin API key', async (t) => {
  const get = await levantar(t, { maxFallos: 3 });
  assert.equal((await get('/health', null)).status, 401);
  assert.equal((await get('/health', 'mala')).status, 401);
  assert.equal((await get('/health', null)).status, 429);
  assert.equal((await get('/health')).status, 429);
});

test('agrega el uso de CPU por proceso sobre la capacidad total', () => {
  const antes = new Map([[1, { proceso: 'node', ticks: 0 }], [2, { proceso: 'node', ticks: 100 }], [3, { proceso: 'viejo', ticks: 500 }]]);
  const despues = new Map([[1, { proceso: 'node', ticks: 100 }], [2, { proceso: 'node', ticks: 200 }], [3, { proceso: 'otro', ticks: 900 }]]);
  assert.deepEqual(agregarCpu(antes, despues, 2, 4), [{ proceso: 'node', cantidad: 2, pct: 25 }]);
  assert.deepEqual(agregarCpu(null, despues, 2, 4), []);
});
