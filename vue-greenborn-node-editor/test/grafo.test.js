import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearGrafo, crearHistorial } from '../src/index.js';

function grafoBase() {
  const g = crearGrafo();
  g.agregarNodo({ id: 'a', tipo: 'inicio', x: 0, y: 0, salidas: [{ id: 'out', nombre: 'Salida' }] });
  g.agregarNodo({
    id: 'b',
    tipo: 'accion',
    x: 200,
    y: 0,
    entradas: [{ id: 'in', nombre: 'Entrada' }],
    salidas: [{ id: 'out', nombre: 'Salida' }],
  });
  g.agregarNodo({ id: 'c', tipo: 'fin', x: 400, y: 0, entradas: [{ id: 'in', nombre: 'Entrada' }] });
  return g;
}

test('agrega nodos y los lista con copias independientes', () => {
  const g = grafoBase();
  assert.equal(g.listarNodos().length, 3);
  const n = g.obtener('a');
  n.x = 999;
  assert.equal(g.obtener('a').x, 0, 'modificar la copia no altera el grafo');
});

test('rechaza ids duplicados y datos inválidos', () => {
  const g = grafoBase();
  assert.throws(() => g.agregarNodo({ id: 'a', tipo: 't', x: 0, y: 0 }), /Ya existe/);
  assert.throws(() => g.agregarNodo({ id: 'z', tipo: 't', x: NaN, y: 0 }), /x es requerido/);
  assert.throws(() => g.agregarNodo({ tipo: 't', x: 0, y: 0 }), /id es requerido/);
  assert.throws(
    () => g.agregarNodo({ id: 'q', tipo: 't', x: 0, y: 0, entradas: [{ id: 'p', nombre: 'P' }, { id: 'p', nombre: 'P' }] }),
    /Puerto duplicado/,
  );
});

test('conecta salida con entrada', () => {
  const g = grafoBase();
  const c = g.conectar({ id: 'c1', origen: { nodo: 'a', puerto: 'out' }, destino: { nodo: 'b', puerto: 'in' } });
  assert.deepEqual(c.origen, { nodo: 'a', puerto: 'out' });
  assert.equal(g.listarConexiones().length, 1);
});

test('rechaza conexiones inválidas', () => {
  const g = grafoBase();
  g.conectar({ id: 'c1', origen: { nodo: 'a', puerto: 'out' }, destino: { nodo: 'b', puerto: 'in' } });
  // Autoconexión
  assert.throws(
    () => g.conectar({ id: 'x', origen: { nodo: 'b', puerto: 'out' }, destino: { nodo: 'b', puerto: 'in' } }),
    /consigo mismo/,
  );
  // Puerto inexistente
  assert.throws(
    () => g.conectar({ id: 'x', origen: { nodo: 'a', puerto: 'nope' }, destino: { nodo: 'b', puerto: 'in' } }),
    /no tiene salida "nope"/,
  );
  // Dirección invertida: entrada usada como origen
  assert.throws(
    () => g.conectar({ id: 'x', origen: { nodo: 'b', puerto: 'in' }, destino: { nodo: 'c', puerto: 'in' } }),
    /no tiene salida "in"/,
  );
  // Entrada ya ocupada
  assert.throws(
    () => g.conectar({ id: 'x', origen: { nodo: 'a', puerto: 'out' }, destino: { nodo: 'b', puerto: 'in' } }),
    /ya está conectada/,
  );
  // Id de conexión repetido
  assert.throws(
    () => g.conectar({ id: 'c1', origen: { nodo: 'b', puerto: 'out' }, destino: { nodo: 'c', puerto: 'in' } }),
    /Ya existe una conexión/,
  );
  // Nodo inexistente
  assert.throws(
    () => g.conectar({ id: 'y', origen: { nodo: 'zz', puerto: 'out' }, destino: { nodo: 'c', puerto: 'in' } }),
    /No existe el nodo "zz"/,
  );
});

test('una salida puede tener varias conexiones salientes', () => {
  const g = grafoBase();
  g.agregarNodo({ id: 'd', tipo: 'fin', x: 0, y: 200, entradas: [{ id: 'in', nombre: 'E' }] });
  g.conectar({ id: 'c1', origen: { nodo: 'a', puerto: 'out' }, destino: { nodo: 'b', puerto: 'in' } });
  g.conectar({ id: 'c2', origen: { nodo: 'a', puerto: 'out' }, destino: { nodo: 'd', puerto: 'in' } });
  assert.equal(g.listarConexiones().length, 2);
});

test('mover nodo cambia solo la posición', () => {
  const g = grafoBase();
  g.moverNodo('b', 50, 60);
  assert.deepEqual([g.obtener('b').x, g.obtener('b').y], [50, 60]);
});

test('eliminar nodo borra también sus conexiones', () => {
  const g = grafoBase();
  g.conectar({ id: 'c1', origen: { nodo: 'a', puerto: 'out' }, destino: { nodo: 'b', puerto: 'in' } });
  g.conectar({ id: 'c2', origen: { nodo: 'b', puerto: 'out' }, destino: { nodo: 'c', puerto: 'in' } });
  g.eliminarNodo('b');
  assert.equal(g.obtener('b'), null);
  assert.equal(g.listarConexiones().length, 0);
});

test('desconectar y actualizar datos', () => {
  const g = grafoBase();
  g.conectar({ id: 'c1', origen: { nodo: 'a', puerto: 'out' }, destino: { nodo: 'b', puerto: 'in' } });
  g.desconectar('c1');
  assert.equal(g.listarConexiones().length, 0);
  assert.throws(() => g.desconectar('c1'), /No existe la conexión/);
  g.actualizarDatos('b', { url: 'https://ejemplo.test' });
  assert.deepEqual(g.obtener('b').datos, { url: 'https://ejemplo.test' });
});

test('serializa y carga sin perder datos', () => {
  const g = grafoBase();
  g.actualizarDatos('a', { n: 1 });
  g.conectar({ id: 'c1', origen: { nodo: 'a', puerto: 'out' }, destino: { nodo: 'b', puerto: 'in' } });
  const json = JSON.parse(JSON.stringify(g.serializar()));
  const otro = crearGrafo();
  otro.cargar(json);
  assert.deepEqual(otro.serializar(), g.serializar());
});

test('cargar rechaza versión desconocida y conexiones rotas', () => {
  const g = crearGrafo();
  assert.throws(() => g.cargar({ version: 9, nodos: [], conexiones: [] }), /Versión de formato/);
  assert.throws(
    () =>
      g.cargar({
        version: 1,
        nodos: [{ id: 'a', tipo: 't', x: 0, y: 0 }],
        conexiones: [{ id: 'c', origen: { nodo: 'a', puerto: 'x' }, destino: { nodo: 'a', puerto: 'y' } }],
      }),
    /no tiene salida/,
  );
});

test('historial: deshacer y rehacer', () => {
  const g = grafoBase();
  const h = crearHistorial(g);
  assert.equal(h.puedeDeshacer(), false);
  h.ejecutar((x) => x.moverNodo('a', 10, 10));
  h.ejecutar((x) => x.moverNodo('a', 20, 20));
  assert.equal(g.obtener('a').x, 20);
  assert.equal(h.deshacer(), true);
  assert.equal(g.obtener('a').x, 10);
  assert.equal(h.rehacer(), true);
  assert.equal(g.obtener('a').x, 20);
  assert.equal(h.rehacer(), false);
});

test('historial: una operación fallida no deja cambios ni entra al historial', () => {
  const g = grafoBase();
  const h = crearHistorial(g);
  assert.throws(() =>
    h.ejecutar((x) => {
      x.moverNodo('a', 5, 5);
      x.eliminarNodo('inexistente');
    }),
  );
  assert.equal(g.obtener('a').x, 0, 'se revierte el movimiento parcial');
  assert.equal(h.puedeDeshacer(), false);
});

test('historial: nueva edición vacía el rehacer', () => {
  const g = grafoBase();
  const h = crearHistorial(g);
  h.ejecutar((x) => x.moverNodo('a', 1, 1));
  h.deshacer();
  h.ejecutar((x) => x.moverNodo('a', 2, 2));
  assert.equal(h.puedeRehacer(), false);
});
