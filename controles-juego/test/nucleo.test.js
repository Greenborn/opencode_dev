import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntrada } from '../src/entrada.js';
import { zonaMuerta } from '../src/util.js';
import { mapaTeclas, vectorTeclas, WASD_Y_FLECHAS } from '../src/fuentes/teclado.js';
import { leerGamepad } from '../src/fuentes/gamepad.js';
import { calcularJoystick, enZona } from '../src/fuentes/tactil.js';
import { escalaInterfaz, hayQueGirar } from '../src/pantalla.js';
import { direccionMundo } from '../src/three/index.js';
import { conectarEscena, zoomVista } from '../src/phaser/index.js';

const cerca = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const ACCIONES = {
  mover: { tipo: 'vector', teclas: WASD_Y_FLECHAS, gamepad: 'izquierdo' },
  saltar: { tipo: 'boton', teclas: ['Space'], gamepad: [0] },
  mirar: { tipo: 'delta', gamepad: 'derecho' },
  zoom: { tipo: 'escala' },
};

test('entrada: valida tipos y nombres', () => {
  assert.throws(() => crearEntrada(), /acciones/);
  assert.throws(() => crearEntrada({ a: { tipo: 'x' } }), /tipo inválido/);
  const e = crearEntrada(ACCIONES);
  assert.throws(() => e.vector('nada'), /desconocida/);
  assert.throws(() => e.vector('saltar'), /es de tipo boton/);
});

test('entrada: el vector suma fuentes sin pasar de 1', () => {
  const e = crearEntrada(ACCIONES);
  e.fijarVector('a', 'mover', 1, 0); e.fijarVector('b', 'mover', 0, 1);
  e.actualizar();
  cerca(Math.hypot(e.vector('mover').x, e.vector('mover').y), 1);
  e.fijarVector('a', 'mover', 0, 0); e.fijarVector('b', 'mover', 0, 0);
  e.actualizar();
  assert.deepEqual(e.vector('mover'), { x: 0, y: 0 });
});

test('entrada: flancos del botón', () => {
  const e = crearEntrada(ACCIONES);
  const leer = () => { e.actualizar(); return [e.activo('saltar'), e.presionado('saltar'), e.soltado('saltar')]; };
  e.fijarBoton('t', 'saltar', true);
  assert.deepEqual(leer(), [true, true, false]);
  assert.deepEqual(leer(), [true, false, false]);
  e.fijarBoton('g', 'saltar', true);   // segundo dispositivo: no es otra pulsación
  assert.deepEqual(leer(), [true, false, false]);
  e.fijarBoton('t', 'saltar', false); e.fijarBoton('g', 'saltar', false);
  assert.deepEqual(leer(), [false, false, true]);
  assert.deepEqual(leer(), [false, false, false]);
});

test('entrada: un toque más corto que un cuadro no se pierde', () => {
  const e = crearEntrada(ACCIONES);
  e.fijarBoton('t', 'saltar', true); e.fijarBoton('t', 'saltar', false);
  e.actualizar();
  assert.equal(e.presionado('saltar'), true);
  e.actualizar();
  assert.equal(e.activo('saltar'), false);
  assert.equal(e.soltado('saltar'), true);
});

test('entrada: delta y escala se acumulan y se consumen', () => {
  const e = crearEntrada(ACCIONES);
  e.sumarDelta('mirar', 1, 2); e.sumarDelta('mirar', 1, 0);
  e.multiplicarEscala('zoom', 2); e.multiplicarEscala('zoom', 1.5); e.multiplicarEscala('zoom', 0);
  e.actualizar();
  assert.deepEqual(e.delta('mirar'), { x: 2, y: 2 });
  assert.equal(e.escala('zoom'), 3);
  e.actualizar();
  assert.deepEqual(e.delta('mirar'), { x: 0, y: 0 });
  assert.equal(e.escala('zoom'), 1);
});

test('entrada: soltarTodo no deja nada pegado', () => {
  const e = crearEntrada(ACCIONES);
  e.fijarVector('a', 'mover', 1, 0); e.fijarBoton('t', 'saltar', true);
  e.soltarTodo(); e.actualizar();
  assert.deepEqual(e.vector('mover'), { x: 0, y: 0 });
  assert.equal(e.activo('saltar'), false);
});

test('zona muerta: sin salto y con tope', () => {
  assert.equal(zonaMuerta(0.1, 0, 0.18).m, 0);
  assert.ok(zonaMuerta(0.19, 0, 0.18).m < 0.02);
  cerca(zonaMuerta(5, 0, 0.18).x, 1);
  assert.equal(zonaMuerta(NaN, 0, 0.18).m, 0);
});

test('teclado: direcciones opuestas se anulan y repetidas no suman', () => {
  const mapa = mapaTeclas(ACCIONES);
  const v = (...t) => vectorTeclas(mapa, new Set(t)).get('mover');
  assert.deepEqual(v('KeyW', 'ArrowUp'), { x: 0, y: -1 });
  assert.deepEqual(v('KeyW', 'KeyS', 'ArrowUp'), { x: 0, y: 0 });
  assert.deepEqual(v('KeyD', 'KeyS'), { x: 1, y: 1 });
  assert.throws(() => mapaTeclas({ a: { tipo: 'vector', teclas: { norte: ['KeyW'] } } }), /norte/);
});

test('gamepad: sticks, cruceta, gatillos y giro por segundo', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const op = { zonaMuerta: 0.18, sensibilidad: 2, dt: 0.5 };
  let r = leerGamepad({ axes: [0.05, 0, 1, 0], buttons }, ACCIONES, op);
  assert.deepEqual(r.vectores.mover, { x: 0, y: 0 });
  cerca(r.deltas.mirar.x, 1);
  buttons[12].pressed = true; buttons[0].value = 0.9;
  r = leerGamepad({ axes: [0, 0, 0, 0], buttons }, ACCIONES, op);
  assert.deepEqual(r.vectores.mover, { x: 0, y: -1 });
  assert.equal(r.botones.saltar, true);
  assert.equal(leerGamepad({ axes: [], buttons: [] }, ACCIONES, op).uso, false);
});

test('joystick en pantalla: la perilla no sale del recorrido', () => {
  const j = calcularJoystick(300, 400, 50, 0.18);
  cerca(Math.hypot(j.px, j.py), 50);
  cerca(j.m, 1);
  assert.equal(enZona(10, 90, 100, 100, 'izquierda', 0.6), true);
  assert.equal(enZona(10, 30, 100, 100, 'izquierda', 0.6), false);
  assert.equal(enZona(10, 90, 100, 100, 'derecha', 0.6), false);
});

test('pantalla: escala y giro', () => {
  assert.equal(escalaInterfaz(1920, 1080), 1);
  cerca(escalaInterfaz(640, 320), 0.8);
  const v = { tactil: true, ancho: 400, alto: 800 };
  assert.equal(hayQueGirar({ ...v, orientacion: 'apaisado' }), true);
  assert.equal(hayQueGirar({ ...v, orientacion: 'vertical' }), false);
  assert.equal(hayQueGirar({ ...v, orientacion: 'libre' }), false);
  assert.equal(hayQueGirar({ ...v, tactil: false, orientacion: 'apaisado' }), false);
});

test('three: adelante y derecha siguen el giro de la cámara', () => {
  const a = direccionMundo({ x: 0, y: -1 }, 0);
  cerca(a.x, 0); cerca(a.z, -1);
  const b = direccionMundo({ x: 0, y: -1 }, Math.PI / 2);
  cerca(b.x, -1); cerca(b.z, 0);
  const c = direccionMundo({ x: 1, y: 0 }, Math.PI / 2);
  cerca(c.x, 0); cerca(c.z, -1);
});

test('phaser: conecta en preupdate y se desconecta con shutdown', async () => {
  const { EventEmitter } = await import('node:events');
  const escena = { events: new EventEmitter() };
  const llamadas = [];
  conectarEscena({ escena, controles: { actualizar: dt => llamadas.push(dt), soltarTodo: () => llamadas.push('soltar') } });
  escena.events.emit('preupdate', 0, 500);
  escena.events.emit('pause');
  escena.events.emit('shutdown');
  escena.events.emit('preupdate', 0, 500);
  assert.deepEqual(llamadas, [0.5, 'soltar']);
  assert.equal(zoomVista(800, 400, 400, 400), 1);
});
