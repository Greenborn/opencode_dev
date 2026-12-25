// T21: puente con controles-juego, con controles falsos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conectarCamara } from '../src/controles/camara.js';
import { crearCamara } from '../src/nucleo/camara.js';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

const DT = 1 / 60;

function controlesFalsos() {
  return {
    habilitado: true,
    d: { x: 0, y: 0 },
    factor: 1,
    pedidas: [],
    delta(accion) { this.pedidas.push(accion); return { x: this.d.x, y: this.d.y }; },
    escala(accion) { this.pedidas.push(accion); return this.factor; },
  };
}

/**
 * Envoltorio de una cámara real que anota las llamadas. No modifica la instancia: cambiar su forma desoptimiza
 * la clase y falsea la medición de memoria del final.
 */
function camaraEspia() {
  const real = crearCamara();
  real.fijarMedidas(800, 600, 1);
  const llamadas = [];
  const anotada = nombre => (...args) => {
    llamadas.push([nombre, ...args]);
    real[nombre](...args);
  };
  return {
    llamadas,
    mover: anotada('mover'),
    zoomEn: anotada('zoomEn'),
    impulsar: anotada('impulsar'),
    actualizar: dt => real.actualizar(dt),
    get x() { return real.x; },
    get y() { return real.y; },
    get ancho() { return real.ancho; },
    get alto() { return real.alto; },
  };
}

function armar(opciones = {}) {
  const controles = controlesFalsos();
  const camara = camaraEspia();
  const puente = conectarCamara({ controles, camara, desplazar: 'mirar', zoom: 'acercar', ...opciones });
  const cuadro = (x = 0, y = 0, dt = DT) => {
    controles.d.x = x;
    controles.d.y = y;
    puente.actualizar(dt);
  };
  const impulsos = () => camara.llamadas.filter(l => l[0] === 'impulsar');
  return { controles, camara, puente, cuadro, impulsos };
}

test('exige controles, cámara y nombres de las acciones', () => {
  const controles = controlesFalsos(), camara = crearCamara();
  const completas = { controles, camara, desplazar: 'mirar', zoom: 'acercar' };
  for (const falta of Object.keys(completas)) {
    assert.throws(() => conectarCamara({ ...completas, [falta]: undefined }), { codigo: 'OPCION_INVALIDA' }, falta);
  }
});

test('rechaza un dt inválido', () => {
  const { puente } = armar();
  for (const dt of [undefined, NaN, -1, Infinity]) assert.throws(() => puente.actualizar(dt), { codigo: 'OPCION_INVALIDA' });
});

test('el delta arrastra el mapa y usa las acciones configuradas', () => {
  const { controles, camara, cuadro } = armar();
  cuadro(10, -4);
  assert.equal(camara.x, -10);
  assert.equal(camara.y, 4);
  assert.deepEqual(controles.pedidas, ['mirar', 'acercar']);
});

test('sin desplazamiento no toca la cámara', () => {
  const { camara, cuadro } = armar();
  for (let i = 0; i < 10; i++) cuadro();
  assert.deepEqual(camara.llamadas, []);
});

test('zoom en el centro de la vista si no hay foco', () => {
  const { controles, camara, cuadro } = armar();
  controles.factor = 2;
  cuadro();
  assert.deepEqual(camara.llamadas, [['zoomEn', 2, 400, 300]]);
  assert.equal(camara.x, 0);
  assert.equal(camara.y, 0);
});

test('zoom en el foco que dan los controles; sin punto, en el centro', () => {
  const { controles, camara, cuadro } = armar();
  const acciones = [];
  controles.foco = accion => { acciones.push(accion); return { x: 100, y: 50 }; };
  controles.factor = 2;
  cuadro();
  assert.deepEqual(camara.llamadas.at(-1), ['zoomEn', 2, 100, 50]);
  controles.foco = () => null;
  cuadro();
  assert.deepEqual(camara.llamadas.at(-1), ['zoomEn', 2, 400, 300]);
  assert.deepEqual(acciones, ['acercar']);
});

test('la inercia se lanza al terminar el arrastre, con las últimas 4 muestras', () => {
  const { camara, cuadro, impulsos } = armar();
  cuadro(100, 100);
  cuadro(100, 100);
  for (const x of [2, 4, 6, 8]) cuadro(x, -x);
  assert.equal(impulsos().length, 0);
  cuadro();
  assert.equal(impulsos().length, 0, 'un cuadro quieto todavía no termina el arrastre');
  cuadro();
  assert.equal(impulsos().length, 1);
  const [, vx, vy] = impulsos()[0];
  assert.ok(Math.abs(vx - 20 / (4 * DT)) < 1e-6, `vx ${vx}`);
  assert.ok(Math.abs(vy + 20 / (4 * DT)) < 1e-6, `vy ${vy}`);
  const x = camara.x;
  camara.actualizar(DT);
  assert.ok(camara.x < x, 'la inercia sigue en el mismo sentido que el arrastre');
  for (let i = 0; i < 10; i++) cuadro();
  assert.equal(impulsos().length, 1, 'se lanza una sola vez');
});

test('a 144 Hz con eventos a 48 Hz no se corta el arrastre y la velocidad es la real', () => {
  const { cuadro, impulsos } = armar();
  const dt = 1 / 144;
  for (let i = 0; i < 30; i++) cuadro(i % 3 === 0 ? 3 : 0, 0, dt);
  assert.equal(impulsos().length, 0);
  for (let i = 0; i < 6; i++) cuadro(0, 0, dt);
  assert.equal(impulsos().length, 1);
  assert.ok(Math.abs(impulsos()[0][1] - 3 / (3 * dt)) < 1e-6);
});

test('un arrastre nuevo no hereda muestras del anterior', () => {
  const { cuadro, impulsos } = armar();
  for (let i = 0; i < 4; i++) cuadro(50, 0);
  cuadro();
  cuadro();
  cuadro(1, 0);
  cuadro();
  cuadro();
  assert.ok(Math.abs(impulsos()[1][1] - 1 / DT) < 1e-6);
});

test('inercia: false no impulsa', () => {
  const { cuadro, impulsos } = armar({ inercia: false });
  for (let i = 0; i < 4; i++) cuadro(10, 10);
  for (let i = 0; i < 5; i++) cuadro();
  assert.equal(impulsos().length, 0);
});

test('un zoom descarta la velocidad del arrastre', () => {
  const { controles, cuadro, impulsos } = armar();
  cuadro(10, 0);
  controles.factor = 1.1;
  cuadro();
  controles.factor = 1;
  for (let i = 0; i < 5; i++) cuadro();
  assert.equal(impulsos().length, 0);
});

test('la pausa no deja inercia pendiente', () => {
  const { controles, camara, cuadro, impulsos } = armar();
  for (let i = 0; i < 4; i++) cuadro(10, 0);
  controles.habilitado = false;
  cuadro();
  controles.habilitado = true;
  for (let i = 0; i < 5; i++) cuadro();
  assert.deepEqual(impulsos(), [['impulsar', 0, 0]]);
  const x = camara.x;
  camara.actualizar(DT);
  assert.equal(camara.x, x);
});

test('la pausa cancela la inercia ya lanzada', () => {
  const { controles, camara, cuadro } = armar();
  for (let i = 0; i < 4; i++) cuadro(10, 0);
  cuadro();
  cuadro();
  controles.habilitado = false;
  cuadro();
  const x = camara.x;
  camara.actualizar(DT);
  assert.equal(camara.x, x);
});

test('después de destruir no hace nada', () => {
  const { controles, camara, puente, cuadro } = armar();
  puente.destruir();
  controles.factor = 2;
  cuadro(10, 10);
  assert.deepEqual(camara.llamadas, []);
  assert.deepEqual(controles.pedidas, []);
});

test('el puente no asigna memoria por cuadro', () => {
  // delta() devuelve siempre el mismo objeto: la asignación de controles-juego no se mide acá.
  const d = { x: 0, y: 0 };
  const puente = conectarCamara({
    controles: { habilitado: true, delta: () => d, escala: () => 1 },
    camara: crearCamara(), desplazar: 'mirar', zoom: 'acercar',
  });
  const bytes = bytesPorLlamada(i => {
    d.x = (i & 15) < 8 ? 3 : 0;
    puente.actualizar(DT);
  });
  assert.ok(bytes < SIN_ASIGNACIONES, `${bytes} bytes por llamada`);
});
