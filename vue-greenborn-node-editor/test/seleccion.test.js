import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearGrafo } from '../src/index.js';
import {
  seleccionVacia, seleccionarUno, alternar, seleccionarVarios, limpiar,
  depurar, estaSeleccionado, aListas,
} from '../src/core/seleccion.js';

test('seleccionarUno reemplaza y no muta', () => {
  const a = seleccionarUno(seleccionVacia(), 'nodo', 'a');
  const b = seleccionarUno(a, 'conexion', 'c1');
  assert.deepEqual(aListas(a), { nodos: ['a'], conexiones: [] });
  assert.deepEqual(aListas(b), { nodos: [], conexiones: ['c1'] });
});

test('alternar dos veces vuelve al inicio', () => {
  const ini = seleccionarVarios(seleccionVacia(), 'nodo', ['a']);
  const dos = alternar(alternar(ini, 'nodo', 'b'), 'nodo', 'b');
  assert.deepEqual(aListas(dos), aListas(ini));
  assert.equal(estaSeleccionado(alternar(ini, 'nodo', 'b'), 'nodo', 'b'), true);
  assert.deepEqual(aListas(ini).nodos, ['a']);
});

test('seleccionarVarios con y sin añadir; limpiar', () => {
  const s = seleccionarUno(seleccionVacia(), 'nodo', 'a');
  assert.deepEqual(aListas(seleccionarVarios(s, 'nodo', ['b', 'c'])).nodos, ['b', 'c']);
  assert.deepEqual(aListas(seleccionarVarios(s, 'nodo', ['b'], { añadir: true })).nodos, ['a', 'b']);
  assert.deepEqual(aListas(limpiar(s)), { nodos: [], conexiones: [] });
});

test('depurar quita ids inexistentes del grafo real', () => {
  const g = crearGrafo();
  g.agregarNodo({ id: 'a', tipo: 't', x: 0, y: 0 });
  const s = seleccionarVarios(seleccionVacia(), 'nodo', ['a', 'zzz']);
  assert.deepEqual(aListas(depurar(s, g)).nodos, ['a']);
});

test('tipo inválido lanza Error', () => {
  assert.throws(() => seleccionarUno(seleccionVacia(), 'x', 'a'), Error);
  assert.throws(() => alternar(seleccionVacia(), 'x', 'a'), Error);
  assert.throws(() => estaSeleccionado(seleccionVacia(), 'x', 'a'), Error);
});
