import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarGrafo, validarNodo, MAX_NODOS } from '../src/index.js';

const comando = (id, ejecutable = 'echo', argumentos = ['hola']) => ({
  id, tipo: 'comando', x: 0, y: 0, entradas: [], salidas: [], datos: { ejecutable, argumentos },
});
const espera = (id, segundos = 1) => ({ id, tipo: 'espera', x: 0, y: 0, entradas: [], salidas: [], datos: { segundos } });
const conexion = (id, origen, destino) => ({ id, origen: { nodo: origen, puerto: 'out' }, destino: { nodo: destino, puerto: 'in' } });
const grafo = (nodos, conexiones = []) => ({ version: 1, nodos, conexiones });

test('acepta un grafo válido con comando y espera', () => {
  const r = validarGrafo(grafo([comando('a'), espera('b'), comando('c')], [conexion('c1', 'a', 'b'), conexion('c2', 'b', 'c')]));
  assert.deepEqual(r, { ok: true, errores: [] });
});

test('acepta grafo vacío', () => {
  assert.equal(validarGrafo(grafo([])).ok, true);
});

test('rechaza un ciclo', () => {
  const r = validarGrafo(grafo([comando('a'), comando('b')], [conexion('c1', 'a', 'b'), conexion('c2', 'b', 'a')]));
  assert.equal(r.ok, false);
  assert.ok(r.errores.includes('El grafo tiene ciclos'));
});

test('rechaza una conexión a un nodo inexistente', () => {
  const r = validarGrafo(grafo([comando('a')], [conexion('c1', 'a', 'zz')]));
  assert.equal(r.ok, false);
  assert.ok(r.errores.some((e) => e.includes('inexistente')));
});

test('rechaza versión distinta de 1', () => {
  const r = validarGrafo({ version: 2, nodos: [], conexiones: [] });
  assert.equal(r.ok, false);
  assert.ok(r.errores.includes('Versión de grafo no soportada'));
});

test('rechaza más nodos que el límite', () => {
  const nodos = Array.from({ length: MAX_NODOS + 1 }, (_, i) => comando(`n${i}`));
  const r = validarGrafo(grafo(nodos));
  assert.equal(r.ok, false);
  assert.ok(r.errores.some((e) => e.includes('hasta 500 nodos')));
});

test('rechaza un tipo de nodo desconocido', () => {
  const r = validarNodo({ id: 'x', tipo: 'http', datos: {} });
  assert.deepEqual(r, ['Tipo de nodo no soportado: http']);
});

test('rechaza argumentos que no son texto', () => {
  const r = validarNodo(comando('a', 'echo', ['ok', 5]));
  assert.ok(r.some((e) => e.includes('lista de textos')));
});

test('rechaza ejecutable vacío o con NUL', () => {
  assert.ok(validarNodo(comando('a', '  ')).length > 0);
  assert.ok(validarNodo(comando('a', 'ec\0ho')).some((e) => e.includes('no permitidos')));
});

test('sin lista blanca (null) no exige ejecutables permitidos', () => {
  assert.deepEqual(validarNodo(comando('a', 'cualquiera'), { comandosPermitidos: null }), []);
});

test('con lista blanca rechaza ejecutables fuera de la lista', () => {
  const errores = validarNodo(comando('a', 'rm'), { comandosPermitidos: ['echo'] });
  assert.ok(errores.some((e) => e.includes('lista blanca')));
  assert.deepEqual(validarNodo(comando('a', 'echo'), { comandosPermitidos: ['echo'] }), []);
});

test('la espera acepta 0 a 3600 segundos y rechaza fuera de rango', () => {
  assert.deepEqual(validarNodo(espera('a', 0)), []);
  assert.deepEqual(validarNodo(espera('a', 3600)), []);
  assert.equal(validarNodo(espera('a', -1)).length, 1);
  assert.equal(validarNodo(espera('a', 3601)).length, 1);
  assert.equal(validarNodo(espera('a', '5')).length, 1);
});

test('rechaza ids de nodo repetidos', () => {
  const r = validarGrafo(grafo([comando('a'), comando('a')]));
  assert.ok(r.errores.some((e) => e.includes('repetido')));
});
