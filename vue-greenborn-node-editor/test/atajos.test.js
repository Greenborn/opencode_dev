import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarTecla } from '../src/core/atajos.js';

const casos = [
  [{ key: 'Delete' }, 'borrar'],
  [{ key: 'Backspace' }, 'borrar'],
  [{ key: 'z', ctrlKey: true }, 'deshacer'],
  [{ key: 'Z', metaKey: true }, 'deshacer'],
  [{ key: 'y', ctrlKey: true }, 'rehacer'],
  [{ key: 'Y', metaKey: true }, 'rehacer'],
  [{ key: 'z', ctrlKey: true, shiftKey: true }, 'rehacer'],
  [{ key: 'Z', metaKey: true, shiftKey: true }, 'rehacer'],
  [{ key: 'z' }, null],
  [{ key: 'y' }, null],
  [{ key: 'a', ctrlKey: true }, null],
];

for (const [ev, esperado] of casos) {
  test(`${JSON.stringify(ev)} -> ${esperado}`, () => {
    assert.equal(interpretarTecla(ev), esperado);
  });
}

test('key requerido', () => {
  assert.throws(() => interpretarTecla({}), Error);
});
