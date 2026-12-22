import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ejecutarGrafo, MARCA_TRUNCADO } from '../src/ejecutor.js';

// Se usa el propio binario de node para ser portable (sin depender de echo/sleep del sistema).
const NODE = process.execPath;
const cmd = (id, argumentos) => ({ id, tipo: 'comando', x: 0, y: 0, entradas: [], salidas: [], datos: { ejecutable: NODE, argumentos } });
const esp = (id, segundos) => ({ id, tipo: 'espera', x: 0, y: 0, entradas: [], salidas: [], datos: { segundos } });
const grafo = (nodos, conexiones = []) => ({ version: 1, nodos, conexiones });
const con = (o, d) => ({ id: `${o}-${d}`, origen: { nodo: o, puerto: 'out' }, destino: { nodo: d, puerto: 'in' } });

function correr(params) {
  const eventos = [];
  const controller = params.controller ?? new AbortController();
  const promesa = ejecutarGrafo({
    grafo: params.grafo,
    timeoutPasoMs: params.timeoutPasoMs ?? 10000,
    maxSalidaBytes: params.maxSalidaBytes ?? 65536,
    signal: controller.signal,
    onEvento: (e) => { eventos.push(e); },
  });
  return { promesa, eventos, controller };
}

const ultimoPaso = (eventos, id) => eventos.filter((e) => e.tipo === 'paso' && e.paso.nodo_id === id).at(-1).paso;

test('ejecuta comandos en orden topológico y completa', async () => {
  const { promesa, eventos } = correr({
    grafo: grafo([cmd('b', ['-e', 'console.log("segundo")']), cmd('a', ['-e', 'console.log("primero")'])], [con('a', 'b')]),
  });
  const r = await promesa;
  assert.equal(r.estado, 'completado');
  assert.equal(r.error, null);
  assert.deepEqual(r.pasos.map((p) => p.nodo_id), ['a', 'b']);
  assert.equal(ultimoPaso(eventos, 'a').estado, 'ok');
  assert.equal(ultimoPaso(eventos, 'a').codigo_salida, 0);
  assert.match(ultimoPaso(eventos, 'a').salida, /primero/);
  const salidas = eventos.filter((e) => e.tipo === 'salida').map((e) => e.fragmento).join('');
  assert.match(salidas, /segundo/);
});

test('un código de salida distinto de 0 falla el paso y omite los siguientes', async () => {
  const { promesa, eventos } = correr({
    grafo: grafo([cmd('a', ['-e', 'process.exit(3)']), cmd('b', ['-e', '1'])], [con('a', 'b')]),
  });
  const r = await promesa;
  assert.equal(r.estado, 'error');
  assert.equal(r.error, 'El comando terminó con código 3');
  assert.equal(ultimoPaso(eventos, 'a').codigo_salida, 3);
  assert.equal(ultimoPaso(eventos, 'b').estado, 'omitido');
});

test('timeout por paso marca error', async () => {
  const { promesa } = correr({
    grafo: grafo([cmd('a', ['-e', 'setTimeout(() => {}, 60000)'])]),
    timeoutPasoMs: 300,
  });
  const r = await promesa;
  assert.equal(r.estado, 'error');
  assert.match(r.error, /Tiempo de espera agotado/);
});

test('cancelar durante un comando largo deja estado cancelado y omite el resto', async () => {
  const controller = new AbortController();
  const { promesa, eventos } = correr({
    grafo: grafo([cmd('a', ['-e', 'setTimeout(() => {}, 60000)']), cmd('b', ['-e', '1'])], [con('a', 'b')]),
    controller,
  });
  setTimeout(() => controller.abort(), 200);
  const r = await promesa;
  assert.equal(r.estado, 'cancelado');
  assert.equal(ultimoPaso(eventos, 'a').estado, 'cancelado');
  assert.equal(ultimoPaso(eventos, 'b').estado, 'omitido');
});

test('ejecutable inexistente devuelve error explícito', async () => {
  const nodo = { id: 'a', tipo: 'comando', x: 0, y: 0, entradas: [], salidas: [], datos: { ejecutable: 'no-existe-xyz-123', argumentos: [] } };
  const r = await correr({ grafo: grafo([nodo]) }).promesa;
  assert.equal(r.estado, 'error');
  assert.match(r.error, /No se pudo ejecutar "no-existe-xyz-123"/);
});

test('la salida se trunca al límite y marca el truncado', async () => {
  const { promesa, eventos } = correr({
    grafo: grafo([cmd('a', ['-e', 'process.stdout.write("x".repeat(5000))'])]),
    maxSalidaBytes: 1000,
  });
  const r = await promesa;
  assert.equal(r.estado, 'completado');
  const salida = ultimoPaso(eventos, 'a').salida;
  assert.ok(salida.endsWith(MARCA_TRUNCADO));
  assert.ok(Buffer.byteLength(salida.slice(0, -MARCA_TRUNCADO.length)) <= 1000);
});

test('los nodos de espera completan y respetan la cancelación', async () => {
  const r = await correr({ grafo: grafo([esp('e', 0)]) }).promesa;
  assert.equal(r.estado, 'completado');
  const controller = new AbortController();
  const pendiente = correr({ grafo: grafo([esp('e', 60)]), controller });
  setTimeout(() => controller.abort(), 50);
  assert.equal((await pendiente.promesa).estado, 'cancelado');
});

test('un grafo con ciclos no se ejecuta', async () => {
  await assert.rejects(correr({ grafo: grafo([cmd('a', ['-e', '1']), cmd('b', ['-e', '1'])], [con('a', 'b'), con('b', 'a')]) }).promesa, /ciclos/);
});
