import test from 'node:test';
import assert from 'node:assert/strict';
import { ESCENAS, VARIANTES, crearPar, disparidadEsperada, evaluarDisparidad } from '@greenborn/profundidad-3d/sintetico';
import { VARIANTES_PRUEBA } from './ayudas/pares.js';
import { exigirTiempo } from './ayudas/tiempos.js';

const chico = { ancho: 320, alto: 240 };
const identidad = () => ({ HI: Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1), HD: Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1) });
const gris = (img, i) => 0.299 * img.datos[4 * i] + 0.587 * img.datos[4 * i + 1] + 0.114 * img.datos[4 * i + 2];

test('alineado: y se conserva y la disparidad es f·B/Z', () => {
  for (const escena of ESCENAS) {
    const par = crearPar({ escena, ...chico });
    assert.equal(par.focalPx, 320);
    assert.equal(par.lineaBase, 0.35);
    let visibles = 0;
    for (let y = 0; y < 240; y++) {
      for (let x = 0; x < 320; x++) {
        const i = y * 320 + x, Z = par.profundidad.datos[i];
        assert.ok(Z > 2 && Z <= 8.0001, `Z ${Z}`);
        assert.ok(Math.abs(par.correspondenciaY.datos[i] - y) < 1e-3);
        assert.ok(Math.abs(x - par.correspondenciaX.datos[i] - par.focalPx * par.lineaBase / Z) < 1e-3);
        visibles += par.visible.datos[i];
      }
    }
    assert.ok(visibles > 0.8 * 320 * 240 && visibles < 0.99 * 320 * 240, `${escena}: ${visibles}`);
  }
});

test('reproyectar los píxeles visibles da un gris parecido sin ruido, en todas las variantes', () => {
  assert.deepEqual(Object.keys(VARIANTES_PRUEBA), [...VARIANTES]);
  for (const escena of ESCENAS) {
    for (const variante of VARIANTES) {
      const par = crearPar({ escena, variante, ...chico, ruido: 0, exposicion: 1 });
      const difs = [];
      for (let i = 0; i < 320 * 240; i++) {
        if (!par.visible.datos[i]) continue;
        const x = par.correspondenciaX.datos[i], y = par.correspondenciaY.datos[i];
        const x0 = Math.min(318, Math.floor(x)), y0 = Math.min(238, Math.floor(y)), fx = x - x0, fy = y - y0, p = y0 * 320 + x0;
        const v = (gris(par.derecha, p) * (1 - fx) + gris(par.derecha, p + 1) * fx) * (1 - fy)
          + (gris(par.derecha, p + 320) * (1 - fx) + gris(par.derecha, p + 321) * fx) * fy;
        difs.push(Math.abs(v - gris(par.izquierda, i)));
      }
      const media = difs.reduce((a, b) => a + b, 0) / difs.length;
      assert.ok(media < 6, `${escena} ${variante}: diferencia media ${media.toFixed(2)}`);
    }
  }
});

test('misma semilla, mismos bytes; otra semilla, otra imagen', () => {
  const opciones = { escena: 'esferas', variante: 'mano', ancho: 80, alto: 60 };
  const a = crearPar(opciones), b = crearPar(opciones), c = crearPar({ ...opciones, semilla: 2 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.izquierda.datos, c.izquierda.datos);
});

test('opciones inválidas', () => {
  for (const o of [{}, { escena: 'x' }, { escena: 'esferas', variante: 'x' }, { escena: 'esferas', ancho: 0 }, { escena: 'esferas', ruido: -1 }]) {
    assert.throws(() => crearPar(o), e => e.codigo === 'OPCION_INVALIDA');
  }
});

test('evaluarDisparidad contra un caso calculado a mano', () => {
  const mapa = datos => ({ ancho: 6, alto: 1, datos: Float32Array.from(datos) });
  const esperada = mapa([10, 10, 10, 10, 10, NaN]);
  const estimada = mapa([10, 11.5, 13, NaN, 50, 10]);
  const mascara = { ancho: 6, alto: 1, datos: Uint8Array.of(1, 1, 1, 1, 0, 1) };
  // Evaluados: 0 a 3. Estimados: 0, 1 y 2, con errores 0, 1,5 y 3.
  assert.deepEqual(evaluarDisparidad(estimada, esperada, mascara, { borde: 0 }),
    { densidad: 0.75, mal1: 2 / 3, mal2: 1 / 3, errorMedio: 1.5 });
  const cero = { densidad: 0, mal1: 0, mal2: 0, errorMedio: 0 };
  assert.deepEqual(evaluarDisparidad(estimada, esperada, { ...mascara, datos: new Uint8Array(6) }, { borde: 0 }), cero);
  assert.deepEqual(evaluarDisparidad(estimada, esperada, mascara), cero);
  assert.throws(() => evaluarDisparidad(estimada, esperada, { ancho: 5, alto: 1, datos: new Uint8Array(5) }), e => e.codigo === 'MEDIDAS_DISTINTAS');
});

test('con la identidad, disparidadEsperada coincide con la directa', () => {
  const par = crearPar({ escena: 'escalones', variante: 'mano', ...chico });
  const v = disparidadEsperada(par, identidad());
  assert.deepEqual(v.visible.datos, par.visible.datos);
  for (let y = 0, i = 0; y < 240; y++) {
    for (let x = 0; x < 320; x++, i++) {
      assert.ok(Math.abs(v.disparidad.datos[i] - (x - par.correspondenciaX.datos[i])) < 1e-4);
      assert.ok(Math.abs(v.errorVertical.datos[i] - (y - par.correspondenciaY.datos[i])) < 1e-4);
    }
  }
});

test('con una traslación en HI y HD, la verdad se desplaza igual y lo de afuera es NaN', () => {
  const par = crearPar({ escena: 'esferas', ...chico });
  const T = Float64Array.of(1, 0, 7, 0, 1, 3, 0, 0, 1);
  const v = disparidadEsperada(par, { HI: T, HD: T });
  const base = disparidadEsperada(par, identidad());
  assert.ok(Number.isNaN(v.disparidad.datos[0]));
  assert.equal(v.visible.datos[0], 0);
  for (let y = 3; y < 240; y++) {
    for (let x = 7; x < 320; x++) {
      assert.ok(Math.abs(v.disparidad.datos[y * 320 + x] - base.disparidad.datos[(y - 3) * 320 + x - 7]) < 1e-4);
    }
  }
});

test('crearPar a 640 x 480 en menos de 3 s', t => {
  for (const escena of ESCENAS) {
    const inicio = performance.now();
    crearPar({ escena, variante: 'fuerte' });
    const ms = performance.now() - inicio;
    t.diagnostic(`${escena}: ${ms.toFixed(0)} ms`);
    exigirTiempo(t, ms, 3000);
  }
});

test('argumentos ausentes o inválidos: OPCION_INVALIDA con detalle.clave', () => {
  const par = crearPar({ escena: 'escalones', ancho: 16, alto: 12 });
  const clave = esperada => e => e.codigo === 'OPCION_INVALIDA' && e.detalle.clave === esperada;
  assert.throws(() => disparidadEsperada(par, null), clave('rectificacion'));
  assert.throws(() => disparidadEsperada(), clave('par'));
  assert.throws(() => evaluarDisparidad(), clave('estimada'));
  assert.throws(() => crearPar(), clave('escena'));
  assert.throws(() => crearPar({ escena: 'escalones', alto: 1 }), clave('alto'));
  assert.throws(() => crearPar({ escena: 'escalones', ruido: -1 }), clave('ruido'));
});
