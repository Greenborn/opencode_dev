import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { instalarAzar } from '../src/azar.js';
import { navegador, verificarEntorno } from './ayuda.js';

// HTTPS: randomUUID solo existe en contextos seguros.
const URL_PRUEBA = 'https://azar.test/';
let browser;

before(async () => {
  await verificarEntorno();
  browser = await chromium.launch(navegador);
});
after(async () => {
  await browser?.close();
});

async function enPagina(semilla, fn, html = '<!doctype html>') {
  const pagina = await browser.newPage();
  try {
    await pagina.route(URL_PRUEBA, (ruta) => ruta.fulfill({ contentType: 'text/html', body: html }));
    await pagina.addInitScript(instalarAzar, { semilla });
    await pagina.goto(URL_PRUEBA);
    return await pagina.evaluate(fn);
  } finally {
    await pagina.close();
  }
}

const secuencias = () => ({
  alCargar: window.alCargar,
  math: Array.from({ length: 50 }, () => Math.random()),
  cripto: [...crypto.getRandomValues(new Uint32Array(20))],
  uuid: [crypto.randomUUID(), crypto.randomUUID()],
});
const HTML = '<!doctype html><script>window.alCargar = Math.random()</script>';

test('la misma semilla da la misma secuencia en dos páginas; otra semilla, otra', async () => {
  const a = await enPagina(1234, secuencias, HTML);
  const b = await enPagina(1234, secuencias, HTML);
  const c = await enPagina(1235, secuencias, HTML);
  assert.deepEqual(a, b);
  for (const clave of ['alCargar', 'math', 'cripto', 'uuid']) assert.notDeepEqual(a[clave], c[clave], clave);
  assert.ok(a.math.every((n) => n >= 0 && n < 1));
  assert.equal(new Set(a.math).size, a.math.length);
});

test('Math y crypto usan secuencias separadas', async () => {
  const solo = await enPagina(7, () => [Math.random(), Math.random()]);
  const mezclado = await enPagina(7, () => {
    const primero = Math.random();
    crypto.getRandomValues(new Uint8Array(100));
    crypto.randomUUID();
    return [primero, Math.random()];
  });
  assert.deepEqual(mezclado, solo);
});

test('randomUUID tiene formato v4', async () => {
  const uuids = await enPagina(0xffffffff, () => Array.from({ length: 100 }, () => crypto.randomUUID()));
  for (const uuid of uuids) assert.match(uuid, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(new Set(uuids).size, uuids.length);
});

test('getRandomValues respeta los tipos admitidos, la porción de la vista y el límite', async () => {
  const r = await enPagina(99, () => {
    const error = (vista) => {
      try {
        crypto.getRandomValues(vista);
        return null;
      } catch (e) {
        return e.name;
      }
    };
    const tipos = [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, BigInt64Array, BigUint64Array];
    const buffer = new Uint8Array(12);
    const porcion = buffer.subarray(4, 8);
    return {
      admitidos: tipos.map((Tipo) => {
        const vista = new Tipo(8);
        return crypto.getRandomValues(vista) === vista && vista.some((n) => Number(n) !== 0);
      }),
      porcion: [crypto.getRandomValues(porcion) === porcion, [...buffer]],
      rechazados: [new Float32Array(4), new Float64Array(4), new DataView(new ArrayBuffer(4)), [0, 0], null].map(error),
      enElLimite: error(new Uint8Array(65536)),
      excedido: error(new Uint8Array(65537)),
      excedidoEnBytes: error(new Uint32Array(16385)),
    };
  });
  assert.ok(r.admitidos.every(Boolean));
  assert.equal(r.porcion[0], true);
  assert.deepEqual([...r.porcion[1].slice(0, 4), ...r.porcion[1].slice(8)], [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(r.porcion[1].slice(4, 8).some((n) => n !== 0));
  assert.deepEqual(r.rechazados, Array(5).fill('TypeMismatchError'));
  assert.equal(r.enElLimite, null);
  assert.equal(r.excedido, 'QuotaExceededError');
  assert.equal(r.excedidoEnBytes, 'QuotaExceededError');
});
