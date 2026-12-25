import test from 'node:test';
import assert from 'node:assert/strict';
import { empaquetarCelda, idDeCelda, orientacionDeCelda, voltearH, voltearV, rotar90, VOLTEO_D, VOLTEO_H, VOLTEO_V, ID_MAXIMO } from '@greenborn/mapa-tiles';

// Aplica la orientación a un punto centrado en el tile: diagonal, después H y V (y hacia abajo).
function aplicar(celda, x, y) {
  if (celda & VOLTEO_D) [x, y] = [y, x];
  if (celda & VOLTEO_H) x = -x;
  if (celda & VOLTEO_V) y = -y;
  return [x + 0, y + 0];
}
const TODAS = Array.from({ length: 8 }, (_, i) => empaquetarCelda(7, i << 13));

test('empaqueta y desempaqueta', () => {
  for (const id of [1, 77, ID_MAXIMO]) {
    const c = empaquetarCelda(id, VOLTEO_H | VOLTEO_D);
    assert.equal(idDeCelda(c), id);
    assert.equal(orientacionDeCelda(c), VOLTEO_H | VOLTEO_D);
    assert.ok(c <= 0xffff);
  }
});
test('la celda vacía es siempre 0', () => {
  assert.equal(empaquetarCelda(0, VOLTEO_H), 0);
  assert.equal(voltearH(0) + voltearV(0) + rotar90(0), 0);
});
test('rechaza ids fuera de rango', () => {
  for (const id of [-1, 8192, 1.5, NaN, undefined]) assert.throws(() => empaquetarCelda(id), RangeError);
});
test('voltear y rotar actúan sobre lo que se ve, con cualquier orientación previa', () => {
  for (const c of TODAS) {
    const [x, y] = aplicar(c, 1, 2);
    assert.deepEqual(aplicar(voltearH(c), 1, 2), [-x, y]);
    assert.deepEqual(aplicar(voltearV(c), 1, 2), [x, -y]);
    assert.deepEqual(aplicar(rotar90(c), 1, 2), [-y, x]);
  }
});
test('cuatro rotaciones vuelven al inicio', () => {
  for (const c of TODAS) assert.equal(rotar90(rotar90(rotar90(rotar90(c)))), c);
});
