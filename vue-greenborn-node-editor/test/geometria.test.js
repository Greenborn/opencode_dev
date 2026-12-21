import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/core/geometria.js';

const cfg = g.configPorDefecto();
const nodo = (id, x, y, e, s) => ({
  id, tipo: 't', x, y, datos: {},
  entradas: Array.from({ length: e }, (_, i) => ({ id: `e${i}`, nombre: `e${i}` })),
  salidas: Array.from({ length: s }, (_, i) => ({ id: `s${i}`, nombre: `s${i}` })),
});
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('vista: ida y vuelta', () => {
  const v = g.crearVista({ x: 10, y: -5, k: 2 });
  const p = { x: 33, y: 71 };
  const r = g.pantallaAMundo(g.mundoAPantalla(p, v), v);
  cerca(r.x, p.x); cerca(r.y, p.y);
  assert.deepEqual(g.crearVista(), { x: 0, y: 0, k: 1 });
});

test('zoomEnPunto mantiene el punto y limita k', () => {
  const v = g.crearVista({ x: 5, y: 7, k: 1 });
  const c = { x: 100, y: 80 };
  const antes = g.pantallaAMundo(c, v);
  const n = g.zoomEnPunto(v, c, 1.5, { min: 0.2, max: 4 });
  const despues = g.pantallaAMundo(c, n);
  cerca(antes.x, despues.x); cerca(antes.y, despues.y);
  assert.equal(g.zoomEnPunto(v, c, 100, { min: 0.2, max: 4 }).k, 4);
  assert.equal(g.zoomEnPunto(v, c, 0.001, { min: 0.2, max: 4 }).k, 0.2);
});

test('vista: entradas inválidas lanzan', () => {
  const v = g.crearVista();
  assert.throws(() => g.crearVista({ x: NaN }));
  assert.throws(() => g.crearVista({ k: 0 }));
  assert.throws(() => g.zoomEnPunto(v, { x: 0, y: 0 }, 0, { min: 0.1, max: 2 }));
  assert.throws(() => g.zoomEnPunto(v, { x: 0, y: 0 }, -1, { min: 0.1, max: 2 }));
  assert.throws(() => g.pantallaAMundo({ x: Infinity, y: 0 }, v));
  assert.deepEqual(g.panear(v, 3, 4), { x: 3, y: 4, k: 1 });
  assert.throws(() => g.panear(v, NaN, 0));
});

test('dimensiones y puertos', () => {
  assert.equal(g.dimensionesDeNodo(nodo('a', 0, 0, 0, 0), cfg).alto, 60);
  assert.equal(g.dimensionesDeNodo(nodo('a', 0, 0, 1, 0), cfg).alto, 60);
  assert.equal(g.dimensionesDeNodo(nodo('a', 0, 0, 3, 1), cfg).alto, 104);
  assert.equal(g.dimensionesDeNodo(nodo('a', 0, 0, 3, 1), cfg).ancho, 200);
});

test('posicionPuerto: ordenados, equidistantes y dentro', () => {
  const n = nodo('a', 10, 20, 3, 1);
  const { alto } = g.dimensionesDeNodo(n, cfg);
  const ys = [0, 1, 2].map((i) => g.posicionPuerto(n, 'entrada', i, cfg));
  ys.forEach((p) => {
    assert.equal(p.x, 10);
    assert.ok(p.y > 20 + cfg.altoCabecera && p.y < 20 + alto);
  });
  cerca(ys[1].y - ys[0].y, ys[2].y - ys[1].y);
  assert.ok(ys[0].y < ys[1].y);
  const s = g.posicionPuerto(n, 'salida', 0, cfg);
  assert.equal(s.x, 210);
  assert.throws(() => g.posicionPuerto(n, 'salida', 1, cfg));
  assert.deepEqual(g.buscarPuerto(n, 'entrada', 'e2', cfg), ys[2]);
  assert.throws(() => g.buscarPuerto(n, 'entrada', 'zz', cfg));
});

test('bezier', () => {
  const p0 = { x: 0, y: 0 }, p1 = { x: 200, y: 100 };
  assert.deepEqual(g.puntoEnBezier(p0, p1, 0), p0);
  assert.deepEqual(g.puntoEnBezier(p0, p1, 1), p1);
  const d = g.trazoBezier(p0, p1);
  assert.ok(d.startsWith('M 0 0 C '));
  assert.ok(d.endsWith('200 100'));
  assert.equal(d, 'M 0 0 C 100 0 100 100 200 100');
  // retroceso: controles con mínimo, forma S
  assert.equal(g.trazoBezier({ x: 100, y: 0 }, { x: 0, y: 0 }), 'M 100 0 C 150 0 -50 0 0 0');
  assert.deepEqual(g.puntoMedioBezier(p0, p1), { x: 100, y: 50 });
});

test('rects', () => {
  const r = g.normalizarRect({ x: 10, y: 10 }, { x: 0, y: 4 });
  assert.deepEqual(r, { x: 0, y: 4, ancho: 10, alto: 6 });
  assert.ok(g.puntoEnRect({ x: 5, y: 5 }, r));
  assert.ok(!g.puntoEnRect({ x: 11, y: 5 }, r));
  assert.ok(g.rectsIntersectan(r, { x: 9, y: 9, ancho: 5, alto: 5 }));
  assert.ok(!g.rectsIntersectan(r, { x: 20, y: 20, ancho: 5, alto: 5 }));
});

test('hit-testing de nodos y puertos', () => {
  const a = nodo('a', 0, 0, 1, 1), b = nodo('b', 100, 0, 1, 1);
  assert.equal(g.nodoEnPunto([a, b], { x: 150, y: 30 }, cfg).id, 'b');
  assert.equal(g.nodoEnPunto([a, b], { x: 150, y: 500 }, cfg), null);
  assert.equal(g.nodoEnPunto([a, b], { x: 150, y: 10 }, cfg).id, 'b');
  const pe = g.posicionPuerto(a, 'entrada', 0, cfg);
  const h = g.puertoEnPunto([a, b], { x: pe.x + 2, y: pe.y }, cfg);
  assert.equal(h.nodo.id, 'a');
  assert.equal(h.lado, 'entrada');
  assert.equal(h.puerto.id, 'e0');
  assert.equal(g.puertoEnPunto([a, b], { x: 50, y: 500 }, cfg), null);
  assert.deepEqual(g.nodosEnRect([a, b], { x: 90, y: 0, ancho: 5, alto: 5 }, cfg), ['a']);
  assert.deepEqual(g.nodosEnRect([a, b], { x: 0, y: 0, ancho: 500, alto: 5 }, cfg), ['a', 'b']);
});

test('conexiones y distancia', () => {
  const p0 = { x: 0, y: 0 }, p1 = { x: 200, y: 0 };
  cerca(g.distanciaPuntoBezier(p0, p1, { x: 100, y: 0 }), 0);
  assert.ok(g.distanciaPuntoBezier(p0, p1, { x: 100, y: 30 }) > 25);
  const cs = [{ id: 'c1' }];
  const res = () => ({ p0, p1 });
  assert.equal(g.conexionEnPunto(cs, res, { x: 100, y: 3 }), 'c1');
  assert.equal(g.conexionEnPunto(cs, res, { x: 100, y: 50 }), null);
  assert.throws(() => g.conexionEnPunto(cs, null, { x: 0, y: 0 }));
});

test('limites, arrastre y compatibilidad', () => {
  assert.equal(g.limitesDeNodos([], cfg), null);
  const l = g.limitesDeNodos([nodo('a', 0, 0, 1, 1), nodo('b', 300, 100, 3, 1)], cfg);
  assert.deepEqual(l, { x: 0, y: 0, ancho: 500, alto: 204 });
  assert.deepEqual(g.calcularPosicionArrastre({ x: 10, y: 10 }, { x: 20, y: 40 }, 2, 0), { x: 20, y: 30 });
  assert.deepEqual(g.calcularPosicionArrastre({ x: 10, y: 10 }, { x: 27, y: 3 }, 1, 20), { x: 40, y: 20 });
  assert.ok(g.compatiblePuertos({ nodo: 'a', lado: 'salida' }, { nodo: 'b', lado: 'entrada' }));
  assert.ok(!g.compatiblePuertos({ nodo: 'a', lado: 'salida' }, { nodo: 'a', lado: 'entrada' }));
  assert.ok(!g.compatiblePuertos({ nodo: 'a', lado: 'salida' }, { nodo: 'b', lado: 'salida' }));
});

test('dimensionesDeNodo: respeta datos.ui.alto como mínimo', () => {
  const base = g.dimensionesDeNodo(nodo('a', 0, 0, 1, 1), cfg).alto;
  const conAlto = (alto) => ({ ...nodo('a', 0, 0, 1, 1), datos: { ui: { alto } } });
  assert.equal(g.dimensionesDeNodo(conAlto(200), cfg).alto, 200);
  assert.equal(g.dimensionesDeNodo(conAlto(10), cfg).alto, base);
  assert.throws(() => g.dimensionesDeNodo(conAlto(-5), cfg), Error);
  assert.throws(() => g.dimensionesDeNodo(conAlto('x'), cfg), Error);
  assert.throws(() => g.dimensionesDeNodo(conAlto(NaN), cfg), Error);
});
