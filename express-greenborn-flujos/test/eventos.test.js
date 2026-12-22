import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEmisorProgreso, EVENTOS } from '../src/index.js';
import { socketFalso, esperarHasta } from './helpers/entorno.js';

test('la salida se agrupa y se emite como máximo una vez por intervalo', async () => {
  const socket = socketFalso();
  const emisor = crearEmisorProgreso({ socket, intervaloSalidaMs: 50, sala: 'perm:flujos.ver' });
  emisor.salida(1, 'a', 0, 'uno ');
  emisor.salida(1, 'a', 0, 'dos ');
  emisor.salida(1, 'a', 0, 'tres');
  assert.equal(socket.emitidos.length, 0);
  await esperarHasta(() => socket.emitidos.length === 1);
  assert.equal(socket.emitidos[0].evento, EVENTOS.salida);
  assert.equal(socket.emitidos[0].payload.fragmento, 'uno dos tres');
  assert.equal(socket.emitidos[0].sala, 'perm:flujos.ver');
});

test('fin vacía la salida pendiente antes de emitir el cierre', () => {
  const socket = socketFalso();
  const emisor = crearEmisorProgreso({ socket, intervaloSalidaMs: 10000, sala: 'perm:flujos.ver' });
  emisor.salida(2, 'b', 1, 'pendiente');
  emisor.fin(2, { ejecucion_id: 2, estado: 'completado', error: null });
  assert.deepEqual(socket.emitidos.map((e) => e.evento), [EVENTOS.salida, EVENTOS.fin]);
  assert.equal(socket.emitidos[0].payload.fragmento, 'pendiente');
});

test('con socket null el emisor no falla', () => {
  const emisor = crearEmisorProgreso({ socket: null, intervaloSalidaMs: 10, sala: 'perm:flujos.ver' });
  emisor.inicio({});
  emisor.salida(3, 'c', 0, 'x');
  emisor.fin(3, {});
});
