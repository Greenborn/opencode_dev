// Regresión de calidad a 640 x 480: filas `alineado` y `mano` de la sección 3 del plan. Tarea T16.
import test from 'node:test';
import assert from 'node:assert/strict';
import { medirCaso, excesos } from '../bench/calidad.mjs';

const CASOS = [
  ['escalones', 'alineado'], ['escalones', 'mano'],
  ['esferas', 'alineado'], ['esferas', 'mano'],
  ['sinTextura', 'alineado'],
];

for (const [escena, variante] of CASOS) {
  test(`calidad 640 x 480 ${escena} ${variante}`, () => {
    assert.deepEqual(excesos(medirCaso(escena, variante)), []);
  });
}
