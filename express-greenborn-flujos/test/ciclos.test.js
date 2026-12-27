import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ejecutarGrafo, validarGrafo } from '../src/index.js';

const nodo = (id, tipo, datos) => ({ id, tipo, datos });
const con = (origen, destino, puerto = 'salida') => ({ origen: { nodo: origen, puerto }, destino: { nodo: destino, puerto: 'entrada' } });
const eco = (id, texto, extra = {}) => nodo(id, 'comando', {
  ejecutable: process.execPath, argumentos: ['-e', 'process.stdout.write(process.argv[1])', texto], ...extra,
});
const grafo = (nodos, conexiones) => ({ version: 1, nodos, conexiones });

let restantes = 0;
const nodosPersonalizados = {
  lista: { ejecutar: async () => ({ valor: [{ n: 'a' }, { n: 'b' }] }) },
  pendientes: { ejecutar: async () => ({ valor: Array(restantes--).fill(1) }) },
};

async function correr(g) {
  assert.deepEqual(validarGrafo(g, { nodosPersonalizados }).errores, []);
  return ejecutarGrafo({
    grafo: g, nodosPersonalizados, timeoutPasoMs: 5000, maxSalidaBytes: 4096,
    signal: new AbortController().signal, onEvento: () => {},
  });
}
const paso = (r, id) => r.pasos.find((p) => p.nodo_id === id);

test('para recorre una lista y luego sigue por la salida', async () => {
  const r = await correr(grafo(
    [nodo('l', 'lista', { variable: 'notas' }), nodo('p', 'para', { modo: 'lista', lista: 'notas', variable: 'nota' }),
      eco('c', '{{nota.n}}{{nota_indice}} {{.Sin}}'), eco('f', 'fin {{notas.length}}')],
    [con('l', 'p'), con('p', 'c', 'cuerpo'), con('p', 'f')],
  ));
  assert.equal(r.estado, 'completado');
  assert.match(paso(r, 'c').salida, /iteración 1 ---\na1 \{\{\.Sin\}\}\n--- iteración 2 ---\nb2/);
  assert.equal(paso(r, 'f').salida, 'fin 2');
});

test('para anidado por cantidad y lista vacía', async () => {
  const r = await correr(grafo(
    [nodo('a', 'para', { modo: 'veces', veces: 2, variable: 'i' }), nodo('b', 'para', { modo: 'veces', veces: 2, variable: 'j' }),
      eco('c', '{{i}}{{j}};'), nodo('z', 'para', { modo: 'veces', veces: 0 }), eco('n', 'nunca')],
    [con('a', 'b', 'cuerpo'), con('b', 'c', 'cuerpo'), con('a', 'z'), con('z', 'n', 'cuerpo')],
  ));
  assert.equal(paso(r, 'c').salida.match(/\d\d;/g).join(''), '11;12;21;22;');
  assert.equal(paso(r, 'n').estado, 'omitido');
});

test('mientras repite hasta que la condición deja de cumplirse', async () => {
  restantes = 2;
  const r = await correr(grafo(
    [nodo('i', 'pendientes', { variable: 'p' }),
      nodo('m', 'mientras', { izquierda: '{{p.length}}', operador: 'mayor', derecha: '0', maxIteraciones: 5 }),
      nodo('r', 'pendientes', { variable: 'p' })],
    [con('i', 'm'), con('m', 'r', 'cuerpo')],
  ));
  assert.equal(r.estado, 'completado');
  assert.match(paso(r, 'm').salida, /2 iteraciones/);
});

test('mientras corta en el máximo y un error en el cuerpo marca el ciclo', async () => {
  const r = await correr(grafo(
    [nodo('m', 'mientras', { izquierda: '1', operador: 'igual', derecha: '1', maxIteraciones: 3 }), eco('c', 'x'), eco('f', 'no')],
    [con('m', 'c', 'cuerpo'), con('m', 'f')],
  ));
  assert.equal(r.estado, 'error');
  assert.match(r.error, /máximo de 3/);
  assert.equal(paso(r, 'f').estado, 'omitido');
});

test('rechaza un cuerpo que recibe conexiones de afuera', () => {
  const g = grafo(
    [nodo('p', 'para', { modo: 'veces', veces: 1 }), eco('a', 'a'), eco('b', 'b')],
    [con('p', 'a', 'cuerpo'), con('p', 'b'), con('b', 'a')],
  );
  assert.equal(validarGrafo(g).ok, false);
});

test('disparar() encola mientras el flujo corre y pasa las variables', async () => {
  const { default: knex } = await import('knex');
  const { crearMotorFlujos } = await import('../src/index.js');
  const db = knex({ client: 'better-sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true });
  await db.schema.createTable('flujos', (t) => {
    t.increments('id'); t.string('nombre'); t.string('descripcion'); t.text('grafo'); t.boolean('activo'); t.dateTime('updated_at');
  });
  const vistos = [];
  const motor = crearMotorFlujos({
    db, tabla: 'flujos', recurso: 'flujos', socket: null, requirePermission: () => (_q, _s, n) => n(),
    nodosPersonalizados: {
      gatillo: { disparador: true },
      anotar: { ejecutar: async (d, { interpolar }) => { vistos.push(interpolar(d.texto)); return { valor: null }; } },
    },
  });
  await motor.iniciar();
  const g = grafo([nodo('g', 'gatillo', {}), nodo('a', 'anotar', { texto: '{{ev.n}}' })], [con('g', 'a')]);
  const { id } = await motor.servicio.crearFlujo({ nombre: 'x', activo: true, grafo: g });
  await Promise.all([1, 2].map((n) => motor.servicio.disparar(id, 'g', { variables: { ev: { n } } })));
  for (let i = 0; i < 100 && vistos.length < 2; i += 1) await new Promise((r) => setTimeout(r, 10));
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(vistos.sort(), ['1', '2']);
  await db.destroy();
});
