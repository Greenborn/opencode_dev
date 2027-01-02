import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarValor, prepararEscritura } from '../src/validarEntrada.js';
import { normalizarCampos } from '../src/normalizarCampos.js';

const fecha = { field: 'f', type: 'date' };
const numero = { field: 'n', type: 'number' };

test('fechas: se aceptan los formatos listados sin modificar el texto', () => {
  for (const v of [
    '2026-01-31', '2028-02-29', '2026-01-31 23:59', '2026-01-31T23:59:59', '2026-01-31 23:59:59.999999',
    '2026-01-02T03:00:00.000Z', '2026-01-02T03:00:00-03:00',
  ]) assert.deepEqual(validarValor(fecha, v), { ok: true, valor: v }, v);
});

test('fechas: días u horas inexistentes y formatos libres se rechazan', () => {
  for (const v of [
    '2026-02-31', '2027-02-29', '2026-13-01', '1', 'hola 5', '2026-01-31 24:00', '2026-01-31 10:60',
    '2026-01-31Z', '31/01/2026', ' 2026-01-31', 20260131,
  ]) assert.equal(validarValor(fecha, v).ok, false, String(v));
});

test('número: una cadena que desborda a infinito se rechaza', () => {
  assert.equal(validarValor(numero, '9'.repeat(400)).ok, false);
});

test('requerido: solo espacios es vacío; no se recortan los valores ni cambia lo no requerido', () => {
  const campos = normalizarCampos([
    { field: 'n', headerName: 'N', type: 'text', required: true },
    { field: 'o', headerName: 'O', type: 'text' },
  ]);
  const preparar = (datos) => prepararEscritura({ campos, datos, modo: 'crear', logger: console, recurso: 'r', pk: 'id' });
  assert.throws(() => preparar({ n: '   ' }), (err) => err.errors.n === 'Campo requerido');
  assert.deepEqual(preparar({ n: ' a ', o: '   ' }), { n: ' a ', o: '   ' });
});
