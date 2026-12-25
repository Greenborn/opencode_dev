import test from 'node:test';
import assert from 'node:assert/strict';
import { crearMedidor } from '@greenborn/mapa-tiles/bucle';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

test('media y percentiles sobre las últimas muestras', () => {
  const m = crearMedidor({ muestras: 10 });
  assert.equal(m.percentil(0.95), 0);
  for (let i = 1; i <= 15; i++) m.registrar(i);
  assert.equal(m.cantidad, 10);
  assert.equal(m.media(), 10.5);
  assert.equal(m.percentil(0), 6);
  assert.equal(m.percentil(1), 15);
  m.vaciar();
  assert.equal(m.media(), 0);
});
test('con el anillo a medio llenar ignora las posiciones sin usar', () => {
  const m = crearMedidor({ muestras: 10 });
  m.registrar(4); m.registrar(2);
  assert.equal(m.percentil(1), 4);
  assert.equal(m.percentil(0), 2);
});
test('registrar no asigna memoria', () => {
  const m = crearMedidor();
  assert.ok(bytesPorLlamada(i => m.registrar(i * 0.5)) < SIN_ASIGNACIONES);
});
test('valida las muestras', () => assert.throws(() => crearMedidor({ muestras: 0 }), RangeError));
