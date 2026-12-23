import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarGrafo, subgrafoDesde, MAX_PROMPT_BYTES } from '../src/validador.js';
import { AGENTES } from '../src/ejecutor.js';
import { crearCatalogoAgentes, MODELOS_CLAUDE } from '../src/agentes.js';

const nodo = (id, tipo, datos = {}) => ({ id, tipo, x: 0, y: 0, entradas: [], salidas: [], datos });
const con = (o, d) => ({ id: `${o}-${d}`, origen: { nodo: o, puerto: 'out' }, destino: { nodo: d, puerto: 'in' } });
const agente = (id, tipo = 'agente-claude') => nodo(id, tipo, { prompt: 'Hola', modelo: 'sonnet' });

test('acepta disparo y agentes válidos', () => {
  const g = { version: 1, nodos: [nodo('d', 'disparo'), agente('a'), agente('o', 'agente-opencode')], conexiones: [con('d', 'a'), con('a', 'o')] };
  assert.deepEqual(validarGrafo(g), { ok: true, errores: [] });
});

test('rechaza prompt vacío, prompt sobre 64 KB y modelo inválido', () => {
  const vacio = { version: 1, nodos: [nodo('a', 'agente-claude', { prompt: '  ', modelo: 'sonnet' })], conexiones: [] };
  assert.equal(validarGrafo(vacio).ok, false);
  const largo = 'x'.repeat(MAX_PROMPT_BYTES + 1);
  const grande = { version: 1, nodos: [nodo('a', 'agente-claude', { prompt: largo, modelo: 'sonnet' })], conexiones: [] };
  assert.match(validarGrafo(grande).errores.join(' '), /supera/);
  const modelo = { version: 1, nodos: [nodo('a', 'agente-opencode', { prompt: 'x', modelo: '-m; rm' })], conexiones: [] };
  assert.match(validarGrafo(modelo).errores.join(' '), /modelo/);
});

test('subgrafoDesde conserva el nodo y lo alcanzable por conexiones', () => {
  const g = {
    version: 1,
    nodos: [nodo('d', 'disparo'), nodo('a', 'espera', { segundos: 0 }), nodo('b', 'espera', { segundos: 0 }), nodo('x', 'espera', { segundos: 0 })],
    conexiones: [con('d', 'a'), con('a', 'b'), con('x', 'b')],
  };
  const sub = subgrafoDesde(g, 'd');
  assert.deepEqual(sub.nodos.map((n) => n.id).sort(), ['a', 'b', 'd']);
  assert.deepEqual(sub.conexiones.map((c) => c.id).sort(), ['a-b', 'd-a']);
  assert.deepEqual(subgrafoDesde(g, 'a').nodos.map((n) => n.id).sort(), ['a', 'b']);
});

test('los agentes usan argumentos fijos y el modelo elegido', () => {
  assert.deepEqual(AGENTES['agente-claude']('haiku'), { ejecutable: 'claude', argumentos: ['-p', '--model', 'haiku'] });
  assert.deepEqual(AGENTES['agente-opencode']('opencode/big-pickle'), { ejecutable: 'opencode', argumentos: ['run', '-m', 'opencode/big-pickle'] });
});

test('catálogo: claude devuelve alias y opencode parsea la salida de su CLI', async () => {
  const llamadas = [];
  const catalogo = crearCatalogoAgentes({
    ejecutar: async (ejecutable, argumentos) => {
      llamadas.push([ejecutable, argumentos]);
      return 'opencode/big-pickle\nruido de la cli\ndeepseek/deepseek-flash\n';
    },
  });
  assert.deepEqual(await catalogo.listarModelos('claude'), MODELOS_CLAUDE);
  const modelos = await catalogo.listarModelos('opencode');
  assert.deepEqual(modelos.map((m) => m.valor), ['opencode/big-pickle', 'deepseek/deepseek-flash']);
  await catalogo.listarModelos('opencode');
  assert.equal(llamadas.length, 1, 'el listado de opencode se cachea');
  await assert.rejects(() => catalogo.listarModelos('otro'), { status: 404 });
});
