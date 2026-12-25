// Las herramientas de prueba también se prueban: si mienten, los criterios de aceptación no valen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearGLFalso } from './ayudas/gl-falso.js';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';
import { crearAzar } from './ayudas/azar.js';

test('el GL falso registra llamadas y copia los TypedArray', () => {
  const { gl, contar, de } = crearGLFalso({ limites: { MAX_TEXTURE_SIZE: 4096 } });
  const datos = new Uint16Array([1, 2]);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, datos);
  datos[0] = 9;
  assert.equal(contar('texSubImage2D'), 1);
  assert.deepEqual(de('texSubImage2D')[0], ['TEXTURE_2D', 0, new Uint16Array([1, 2])]);
  assert.equal(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096);
  assert.equal(gl.createTexture().tipo, 'Texture');
});
test('bytesPorLlamada distingue código que asigna del que no', () => {
  const fijo = new Float64Array(4);
  let ultimo = null;
  assert.ok(bytesPorLlamada(i => { fijo[i & 3] = i * 1.5; }) < SIN_ASIGNACIONES);
  assert.ok(bytesPorLlamada(i => { ultimo = { i }; }) >= 12);
  assert.ok(ultimo);
});
test('el azar es reproducible', () => {
  const a = crearAzar(5), b = crearAzar(5);
  for (let i = 0; i < 10; i++) { const v = a(); assert.equal(v, b()); assert.ok(v >= 0 && v < 1); }
});
