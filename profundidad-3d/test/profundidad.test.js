import test from 'node:test';
import assert from 'node:assert/strict';
import { aProfundidad, focalDesde35mm } from '@greenborn/profundidad-3d/malla';

const mapa = (valores, ancho = valores.length, alto = 1) => ({ ancho, alto, datos: Float32Array.from(valores) });
const mediana = v => { const s = [...v].sort((a, b) => a - b); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
const percentil = (v, p) => [...v].sort((a, b) => a - b)[Math.round(p * (v.length - 1))];
// Disparidades desparejas entre 3 y 60, sin azar.
const rampa = (n = 5000) => mapa(Array.from({ length: n }, (_, i) => 3 + 57 * (((i * 7919) % n) / n) ** 2), 100, n / 100);
const cerca = (a, b, tolerancia = 1e-5) => assert.ok(Math.abs(a - b) <= tolerancia * Math.max(1, Math.abs(b)), `${a} != ${b}`);

test('métrica: Z = f·B/d, y d <= 0 o no finito es inválido', () => {
  const d = mapa([10, 25, 0.5, 0, -3, NaN, Infinity]);
  const copia = Float32Array.from(d.datos);
  const { profundidad, metrica } = aProfundidad(d, { focalPx: 640, lineaBase: 0.35 });
  assert.equal(metrica, true);
  [10, 25, 0.5].forEach((v, i) => cerca(profundidad.datos[i], 640 * 0.35 / v));
  assert.ok(profundidad.datos.slice(3).every(Number.isNaN));
  assert.deepEqual(d.datos, copia);
});

test('relativa: mediana 1, decreciente con d y cociente igual a relacion', () => {
  const d = rampa();
  d.datos[5] = NaN;
  for (const relacion of [1.5, 4, 10]) {
    const { profundidad, metrica, d0 } = aProfundidad(d, { focalPx: 640, relacion });
    assert.equal(metrica, false);
    assert.ok(Number.isFinite(d0));
    assert.ok(Number.isNaN(profundidad.datos[5]));
    const validos = [...d.datos.keys()].filter(i => i !== 5);
    const z = validos.map(i => profundidad.datos[i]);
    assert.ok(z.every(v => v > 0 && Number.isFinite(v)));
    cerca(mediana(z), 1);
    const orden = validos.sort((a, b) => d.datos[a] - d.datos[b]);
    for (let k = 1; k < orden.length; k++) assert.ok(profundidad.datos[orden[k]] <= profundidad.datos[orden[k - 1]]);
    // Z es decreciente: el percentil 98 de Z corresponde al percentil 2 de d.
    cerca(percentil(z, 0.98) / percentil(z, 0.02), relacion, 0.01);
  }
});

test('relativa: también si falta la focal; invariante a sumar una constante', () => {
  const d = rampa();
  const base = aProfundidad(d, { focalPx: null, lineaBase: 0.35 });
  assert.equal(base.metrica, false);
  const corrido = aProfundidad(mapa(d.datos.map(v => v - 40), 100, 50), { focalPx: 640 });
  base.profundidad.datos.forEach((v, i) => cerca(corrido.profundidad.datos[i], v, 1e-4));
});

test('disparidad constante y todo inválido', () => {
  const constante = aProfundidad(mapa([7, 7, NaN, 7]), { focalPx: 640 });
  assert.deepEqual([...constante.profundidad.datos], [1, 1, NaN, 1]);
  const vacio = aProfundidad(mapa([NaN, NaN]), { focalPx: 640 });
  assert.ok(vacio.profundidad.datos.every(Number.isNaN));
  assert.equal(vacio.d0, 0);
});

test('opciones y entradas inválidas', () => {
  const d = mapa([1, 2]);
  for (const opciones of [{ focalPx: 640, relacion: 1 }, { focalPx: 640, relacion: NaN }, {}, { focalPx: 0 }, { focalPx: 640, lineaBase: -1 }]) {
    assert.throws(() => aProfundidad(d, opciones), e => e.codigo === 'OPCION_INVALIDA');
  }
  assert.throws(() => aProfundidad({ ancho: 3, alto: 1, datos: d.datos }, { focalPx: 640 }), e => e.codigo === 'IMAGEN_INVALIDA');
  assert.throws(() => focalDesde35mm(0, 4000, 3000), e => e.codigo === 'OPCION_INVALIDA');
});

test('sin argumentos requeridos: ErrorProfundidad, no TypeError', () => {
  const d = mapa([1, 2]);
  assert.throws(() => aProfundidad(), { name: 'ErrorProfundidad', codigo: 'IMAGEN_INVALIDA' });
  assert.throws(() => aProfundidad(d), { name: 'ErrorProfundidad', codigo: 'OPCION_INVALIDA', detalle: { clave: 'focalPx' } });
  assert.throws(() => aProfundidad(d, null), { name: 'ErrorProfundidad', codigo: 'OPCION_INVALIDA', detalle: { clave: 'opciones' } });
});

test('detalle de OPCION_INVALIDA: { clave }', () => {
  const d = mapa([1, 2]);
  const casos = [
    [() => aProfundidad(d, { focalPx: 0 }), 'focalPx'],
    [() => aProfundidad(d, { focalPx: 1, lineaBase: -1 }), 'lineaBase'],
    [() => aProfundidad(d, { focalPx: 1, relacion: 1 }), 'relacion'],
    [() => focalDesde35mm(0, 4, 3), 'mm'],
    [() => focalDesde35mm(26, 0, 3), 'ancho'],
    [() => focalDesde35mm(26, 4), 'alto'],
  ];
  for (const [llamada, clave] of casos) assert.throws(llamada, { codigo: 'OPCION_INVALIDA', detalle: { clave } });
});

test('26 mm en 4000 x 3000 da 3.005 px', () => {
  assert.ok(Math.abs(focalDesde35mm(26, 4000, 3000) - 3005) <= 1);
});
