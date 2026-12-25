import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCamara } from '@greenborn/mapa-tiles';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

const cerca = (a, b, tolerancia = 1e-9) => assert.ok(Math.abs(a - b) <= tolerancia, `${a} != ${b}`);

function camaraMovil(opciones) {
  const c = crearCamara(opciones);
  c.fijarMedidas(400, 800, 2);
  return c;
}

test('ida y vuelta pantalla-mundo con parallax 0, 0,5 y 1', () => {
  const c = camaraMovil({ x: 123.4, y: -567.8, zoom: 1.37 });
  const m = new Float64Array(2), p = new Float64Array(2);
  for (const k of [0, 0.5, 1]) {
    const capa = { parallaxX: k, parallaxY: k, desplazamientoX: 7, desplazamientoY: -3 };
    for (const [px, py] of [[0, 0], [400, 800], [13.5, 701]]) {
      c.pantallaAMundo(px, py, m, capa);
      cerca(m[0], 123.4 * k - 400 / 2.74 - 7 + px / 1.37);
      cerca(m[1], -567.8 * k - 800 / 2.74 + 3 + py / 1.37);
      c.mundoAPantalla(m[0], m[1], p, capa);
      cerca(p[0], px);
      cerca(p[1], py);
    }
  }
  c.pantallaAMundo(0, 0, m);
  cerca(m[0], c.vista[0]);
  cerca(m[1], c.vista[1]);
});

test('zoomEn deja fijo el punto bajo el foco, también al llegar al zoom máximo', () => {
  const c = camaraMovil({ x: 50, y: 60, zoom: 2 });
  const antes = new Float64Array(2), despues = new Float64Array(2);
  for (const factor of [1.3, 0.5, 100, 0.001]) {
    c.pantallaAMundo(37, 611, antes);
    c.zoomEn(factor, 37, 611);
    c.pantallaAMundo(37, 611, despues);
    cerca(despues[0], antes[0], 1e-7);
    cerca(despues[1], antes[1], 1e-7);
    assert.ok(c.zoom >= c.zoomMinimo && c.zoom <= c.zoomMaximo);
  }
  assert.equal(c.zoom, 0.25);
});

test('mover arrastra en px CSS: el centro va al revés', () => {
  const c = camaraMovil({ zoom: 2 });
  c.mover(10, -20);
  assert.equal(c.x, -5);
  assert.equal(c.y, 10);
});

function recorrer(fps) {
  const c = camaraMovil({ zoom: 2 });
  c.impulsar(-1000, 600);
  let cuadros = 0;
  while (c.actualizar(1 / fps) && cuadros < 10000) cuadros++;
  assert.ok(cuadros < 10000, 'la inercia no se detiene');
  return [c.x, c.y];
}

test('la inercia recorre lo mismo a 30 y a 120 cuadros por segundo', () => {
  const [ax, ay] = recorrer(30), [bx, by] = recorrer(120);
  assert.ok(ax > 90 && ay < -50);
  assert.ok(Math.abs(ax - bx) / Math.abs(bx) < 0.01);
  assert.ok(Math.abs(ay - by) / Math.abs(by) < 0.01);
});

test('dt cero no avanza, dt enorme no desborda y mover o zoomEn cancelan la inercia', () => {
  const c = camaraMovil();
  c.impulsar(500, 0);
  c.actualizar(0);
  assert.equal(c.x, 0);
  c.actualizar(3600);
  cerca(c.x, -100);
  assert.equal(c.actualizar(1), false);
  c.impulsar(500, 0);
  c.mover(0, 0);
  assert.equal(c.actualizar(1), false);
  c.impulsar(500, 0);
  c.zoomEn(1, 0, 0);
  assert.equal(c.actualizar(1), false);
  c.impulsar(3, 0);
  assert.equal(c.actualizar(1), false);
});

test('version y vista cambian solo cuando cambia algo', () => {
  const c = camaraMovil({ zoom: 2 });
  assert.equal(c.actualizar(0.016), true);
  const version = c.version;
  c.irA(0, 0);
  c.fijarMedidas(400, 800, 2);
  c.mover(0, 0);
  assert.equal(c.actualizar(0.016), false);
  assert.equal(c.version, version);
  c.mover(2, 0);
  assert.equal(c.version, version + 1);
  assert.deepEqual([...c.vista], [-101, -200, 99, 200]);
  assert.equal(c.actualizar(0.016), true);
  c.x = 10;
  assert.equal(c.actualizar(0.016), true);
  assert.equal(c.vista[0], -90);
  c.pixelPerfecto = false;
  assert.equal(c.actualizar(0.016), true);
});

test('medidas 0 x 0 antes del primer fijarMedidas', () => {
  const c = crearCamara({ x: 5, y: 6 });
  assert.deepEqual([...c.vista], [5, 6, 5, 6]);
  const p = new Float64Array(2);
  c.pantallaAMundo(3, 4, p);
  assert.deepEqual([...p], [8, 10]);
  c.zoomEn(2, 0, 0);
  assert.ok([c.x, c.y, c.zoom].every(Number.isFinite));
});

test('girar el dispositivo conserva el centro', () => {
  const c = camaraMovil({ x: 300, y: 500, limites: { x0: 0, y0: 0, x1: 2000, y1: 2000 } });
  c.irA(700, 900);
  c.fijarMedidas(800, 400, 2);
  assert.deepEqual([c.x, c.y], [700, 900]);
});

test('los límites frenan la vista y anulan la velocidad de ese eje', () => {
  const c = camaraMovil({ x: 500, y: 1000, limites: { x0: 0, y0: 0, x1: 1000, y1: 5000 } });
  c.irA(-50, 9999);
  assert.deepEqual([c.x, c.y], [200, 4600]);
  c.irA(250, 1000);
  c.impulsar(4000, -100);
  c.actualizar(0.1);
  assert.equal(c.x, 200);
  const y = c.y;
  c.limites = null;
  c.actualizar(0.1);
  assert.equal(c.x, 200);
  assert.ok(c.y > y, 'el otro eje sigue con inercia');
});

test('límites más chicos que la vista centran el mapa', () => {
  const c = camaraMovil({ limites: { x0: 100, y0: 0, x1: 300, y1: 5000 } });
  assert.equal(c.x, 200);
  c.mover(50, 0);
  assert.equal(c.x, 200);
});

test('zoomMinimo asignado después de crear se respeta', () => {
  const c = camaraMovil();
  c.zoomMinimo = 2;
  assert.equal(c.actualizar(0), true);
  assert.equal(c.zoom, 2);
  c.zoomEn(0.1, 0, 0);
  assert.equal(c.zoom, 2);
});

test('seguir: suavizado, zona muerta, directo y llegada', () => {
  const c = camaraMovil();
  c.seguir(100, 0, 0.1);
  cerca(c.x, 100 * (1 - Math.exp(-0.8)));
  c.irA(0, 0);
  c.seguir(20, -30, 0.1, 8, 40, 60);
  assert.deepEqual([c.x, c.y], [0, 0]);
  c.seguir(50, -100, 0.1, Infinity, 40, 60);
  assert.deepEqual([c.x, c.y], [30, -70]);
  c.seguir(1, 2, 0, Infinity);
  assert.deepEqual([c.x, c.y], [1, 2]);
  c.seguir(500, 500, 0);
  assert.deepEqual([c.x, c.y], [1, 2]);
  for (let i = 0; i < 600; i++) c.seguir(500, 500, 1 / 60);
  assert.deepEqual([c.x, c.y], [500, 500]);
});

test('opciones inválidas', () => {
  const malas = [{ zoom: 0 }, { x: NaN }, { zoomMinimo: 2, zoomMaximo: 1 }, { limites: { x0: 1, y0: 0, x1: 0, y1: 1 } }];
  for (const opciones of malas) assert.throws(() => crearCamara(opciones), e => e.codigo === 'OPCION_INVALIDA');
  const c = crearCamara();
  assert.throws(() => c.fijarMedidas(-1, 10, 1), e => e.codigo === 'OPCION_INVALIDA');
  assert.throws(() => c.fijarMedidas(10, 10, 0), e => e.codigo === 'OPCION_INVALIDA');
  assert.throws(() => c.zoomEn(NaN, 0, 0), e => e.codigo === 'OPCION_INVALIDA');
});

test('sin asignaciones en el camino caliente', () => {
  const c = camaraMovil({ zoom: 2, limites: { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 } });
  const p = new Float64Array(2);
  const capa = { parallaxX: 0.5, parallaxY: 0.5, desplazamientoX: 1, desplazamientoY: 1 };
  const bytes = bytesPorLlamada(i => {
    c.mover(i & 1 ? 3.5 : -3.25, 1);
    c.impulsar(100.5, -50.5);
    c.actualizar(1 / 60);
    c.seguir(10.5, 20.5, 1 / 60);
    c.zoomEn(i & 1 ? 1.01 : 0.99, 100.5, 200.5);
    c.pantallaAMundo(100, 200, p, capa);
    c.mundoAPantalla(10.5, 20.5, p);
  });
  assert.ok(bytes < SIN_ASIGNACIONES, `${bytes} bytes por llamada`);
});
