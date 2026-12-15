import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearClienteTelegram } from '../src/cliente.js';

const silencio = { error() {} };

function respuesta(status, cuerpo) {
  return { ok: status >= 200 && status < 300, status, json: async () => cuerpo };
}

test('exige apiBase', () => {
  assert.throws(() => crearClienteTelegram({ apiBase: '' }), /apiBase/);
  assert.throws(() => crearClienteTelegram({}), /apiBase/);
});

test('listar envía credentials include y devuelve data', async () => {
  let pedido;
  const cliente = crearClienteTelegram({
    apiBase: '/api/telegram/',
    logger: silencio,
    fetchImpl: async (url, init) => {
      pedido = { url, init };
      return respuesta(200, { status: true, data: { bots: [{ id: 1 }], count: 1 } });
    },
  });
  const data = await cliente.listar();
  assert.equal(pedido.url, '/api/telegram/bots');
  assert.equal(pedido.init.credentials, 'include');
  assert.equal(data.count, 1);
});

test('actualizar usa PUT con el id codificado y el cuerpo JSON', async () => {
  let pedido;
  const cliente = crearClienteTelegram({
    apiBase: '/api/telegram',
    logger: silencio,
    fetchImpl: async (url, init) => {
      pedido = { url, init };
      return respuesta(200, { status: true, data: { id: 3 } });
    },
  });
  await cliente.actualizar(3, { nombre: 'X' });
  assert.equal(pedido.url, '/api/telegram/bots/3');
  assert.equal(pedido.init.method, 'PUT');
  assert.deepEqual(JSON.parse(pedido.init.body), { nombre: 'X' });
});

test('un error del servidor se propaga con su mensaje', async () => {
  const cliente = crearClienteTelegram({
    apiBase: '/api/telegram',
    logger: silencio,
    fetchImpl: async () => respuesta(403, { status: false, error: 'Acceso denegado' }),
  });
  await assert.rejects(cliente.eliminar(1), /Acceso denegado/);
});

test('un error de red devuelve un mensaje genérico', async () => {
  const cliente = crearClienteTelegram({
    apiBase: '/api/telegram',
    logger: silencio,
    fetchImpl: async () => {
      throw new TypeError('fetch failed');
    },
  });
  await assert.rejects(cliente.listar(), /No se pudo contactar/);
});
