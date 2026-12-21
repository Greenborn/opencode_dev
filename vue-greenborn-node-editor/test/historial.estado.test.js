import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearGrafo } from '../src/core/grafo.js';
import { crearHistorial } from '../src/core/historial.js';

const nodo = (id) => ({ id, tipo: 't', x: 0, y: 0 });

test('estadoJSON coincide con el grafo tras ejecutar, deshacer, rehacer y cargar', () => {
  const g = crearGrafo();
  const h = crearHistorial(g);
  const sincronizado = () => assert.equal(h.estadoJSON(), JSON.stringify(g.serializar()));

  sincronizado();
  h.ejecutar((x) => x.agregarNodo(nodo('a')));
  sincronizado();
  h.ejecutar((x) => x.agregarNodo(nodo('b')));
  sincronizado();
  h.deshacer();
  sincronizado();
  h.rehacer();
  sincronizado();
  const otro = crearGrafo();
  otro.agregarNodo(nodo('z'));
  h.ejecutar((x) => x.cargar(otro.serializar()));
  sincronizado();
});

test('ejecutar que lanza deja el grafo y estadoJSON en el estado anterior', () => {
  const g = crearGrafo();
  const h = crearHistorial(g);
  h.ejecutar((x) => x.agregarNodo(nodo('a')));
  const antes = JSON.stringify(g.serializar());

  assert.throws(() => h.ejecutar((x) => {
    x.agregarNodo(nodo('z'));
    throw new Error('fallo a propósito');
  }), /fallo a propósito/);

  assert.equal(JSON.stringify(g.serializar()), antes);
  assert.equal(h.estadoJSON(), antes);
  assert.equal(h.estadoJSON(), JSON.stringify(g.serializar()));
});

test('límite de 50 pasos de deshacer', () => {
  const g = crearGrafo();
  const h = crearHistorial(g);
  for (let i = 0; i < 51; i++) {
    h.ejecutar((x) => x.agregarNodo(nodo(`n${i}`)));
  }
  assert.equal(h.puedeDeshacer(), true);
  for (let i = 0; i < 50; i++) {
    assert.equal(h.deshacer(), true, `deshacer ${i + 1} debería devolver true`);
  }
  assert.equal(h.deshacer(), false, 'la 51 debería devolver false');
  assert.equal(h.puedeDeshacer(), false);
});
