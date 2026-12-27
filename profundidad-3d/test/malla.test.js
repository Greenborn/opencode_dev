import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearMapa, crearMascara } from '../src/nucleo/mapas.js';
import { crearMalla, crearNube } from '../src/malla/malla.js';
import { combinarOpciones } from '../src/nucleo/opciones.js';
import { exigirTiempo } from './ayudas/tiempos.js';

function datos(ancho, alto, disparidadDe = () => 10, extra = {}) {
  const disparidad = crearMapa(ancho, alto);
  const profundidad = crearMapa(ancho, alto);
  const imagen = { ancho, alto, datos: new Uint8ClampedArray(4 * ancho * alto) };
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const p = y * ancho + x;
      const d = disparidadDe(x, y);
      disparidad.datos[p] = d;
      profundidad.datos[p] = 100 / d;
      imagen.datos.set([x % 256, y % 256, 7, 255], 4 * p);
    }
  }
  return { profundidad, disparidad, imagen, focalPx: 100, cx: (ancho - 1) / 2, cy: (alto - 1) / 2, ...extra };
}

/** Píxel del que sale cada vértice, por reproyección. */
function pixeles(m, d) {
  const salida = [];
  for (let k = 0; k < m.posiciones.length; k += 3) {
    const z = -m.posiciones[k + 2];
    salida.push([m.posiciones[k] * d.focalPx / z + d.cx, -m.posiciones[k + 1] * d.focalPx / z + d.cy]);
  }
  return salida;
}

/** Comprueba índices, vértices sueltos, normales y sentido de los triángulos. */
function comprobar(m) {
  const n = m.posiciones.length / 3;
  assert.equal(m.normales.length, 3 * n);
  assert.equal(m.colores.length, 3 * n);
  assert.equal(m.uvs.length, 2 * n);
  const usados = new Set(m.indices);
  assert.equal(usados.size, n);
  for (const i of usados) assert.ok(i < n);
  for (let k = 0; k < 3 * n; k += 3) assert.ok(Math.abs(Math.hypot(...m.normales.subarray(k, k + 3)) - 1) < 1e-5);
  for (let t = 0; t < m.indices.length; t += 3) {
    // Antihorario en la proyección (x/-z, y/-z).
    const [a, b, c] = [0, 1, 2].map(e => {
      const k = 3 * m.indices[t + e];
      return [m.posiciones[k] / -m.posiciones[k + 2], m.posiciones[k + 1] / -m.posiciones[k + 2]];
    });
    assert.ok((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0);
  }
}

test('plano frontal: cantidades, normales, sentido, caja, colores y uvs', () => {
  const d = datos(9, 7);
  const m = crearMalla(d);
  comprobar(m);
  assert.equal(m.posiciones.length / 3, 5 * 4);
  assert.equal(m.indices.length / 3, 4 * 3 * 2);
  for (let k = 0; k < m.normales.length; k += 3) assert.deepEqual([...m.normales.subarray(k, k + 3)], [0, 0, 1]);
  assert.deepEqual(m.caja.min.map(v => +v.toFixed(5)), [-0.4, -0.3, -10]);
  assert.deepEqual(m.caja.max.map(v => +v.toFixed(5)), [0.4, 0.3, -10]);
  assert.deepEqual([...m.colores.subarray(3, 6)], [2, 0, 7]);
  assert.ok(Math.abs(m.uvs[2] - 2.5 / 9) < 1e-6 && Math.abs(m.uvs[3] - 0.5 / 7) < 1e-6);
});

test('un píxel inválido quita solo sus triángulos', () => {
  for (const capa of ['disparidad', 'profundidad']) {
    const d = datos(5, 5);
    d[capa].datos[2 * 5 + 2] = NaN;
    const m = crearMalla(d, { paso: 1 });
    comprobar(m);
    assert.equal(m.posiciones.length / 3, 24);
    // Las cuatro celdas que tocan el píxel pasan de dos triángulos a uno.
    assert.equal(m.indices.length / 3, 32 - 4);
  }
});

test('escalón de 10 px: ningún triángulo lo cruza', () => {
  const d = datos(20, 12, x => (x < 9 ? 10 : 20));
  for (const paso of [1, 2, 3]) {
    const m = crearMalla(d, { paso });
    comprobar(m);
    assert.ok(m.indices.length > 0);
    const px = pixeles(m, d);
    for (let t = 0; t < m.indices.length; t += 3) {
      const lados = new Set([0, 1, 2].map(e => px[m.indices[t + e]][0] < 8.5));
      assert.equal(lados.size, 1);
    }
  }
});

test('piso inclinado no se corta; un borde baja el umbral', () => {
  const d = datos(21, 21, (x, y) => 10 + 0.25 * y);
  assert.equal(crearMalla(d, { paso: 2 }).indices.length / 3, 200);
  const inclinado = datos(21, 21, (x, y) => 10 + y);
  assert.equal(crearMalla(inclinado, { paso: 2 }).indices.length / 3, 200);
  const bordes = crearMascara(21, 21);
  bordes.datos[5 * 21 + 5] = 1;
  const m = crearMalla({ ...inclinado, bordes }, { paso: 2 });
  comprobar(m);
  assert.equal(m.indices.length / 3, 198);
});

test('reproyectar da el píxel y las proporciones no cambian con el paso', () => {
  const d = datos(25, 19, (x, y) => 10 + 0.1 * x + 0.05 * y);
  for (const paso of [1, 2, 3]) {
    const m = crearMalla(d, { paso });
    comprobar(m);
    const px = pixeles(m, d);
    px.forEach(([x, y], n) => {
      assert.ok(Math.abs(x - Math.round(x)) < 1e-4 && Math.abs(y - Math.round(y)) < 1e-4);
      assert.equal(Math.abs(Math.round(x) % paso), 0);
      assert.equal(Math.abs(Math.round(y) % paso), 0);
      assert.ok(Math.abs(-m.posiciones[3 * n + 2] - d.profundidad.datos[Math.round(y) * 25 + Math.round(x)]) < 1e-5);
    });
    // Los extremos 0 y 24 (x) y 0 y 18 (y) pertenecen a las tres grillas.
    assert.equal(px.length, (24 / paso + 1) * (18 / paso + 1));
  }
});

test('todo inválido: malla y nube vacías con caja en ceros', () => {
  const d = datos(8, 8, () => NaN);
  for (const m of [crearMalla(d), crearNube(d)]) {
    assert.equal(m.posiciones.length, 0);
    assert.deepEqual(m.caja, { min: [0, 0, 0], max: [0, 0, 0] });
  }
  assert.equal(crearMalla(d).indices.length, 0);
  assert.equal(crearMalla(datos(1, 1)).posiciones.length, 0);
});

test('nube: todos los vértices válidos, con color', () => {
  const d = datos(5, 4);
  d.disparidad.datos[0] = NaN;
  const nube = crearNube(d);
  assert.equal(nube.posiciones.length / 3, 19);
  assert.deepEqual([...nube.colores.subarray(0, 3)], [1, 0, 7]);
  assert.equal(crearNube(d, { paso: 2 }).posiciones.length / 3, 5);
});

test('entradas inválidas', () => {
  const d = datos(4, 4);
  const lanza = (codigo, datosMalos, opciones) => assert.throws(() => crearMalla(datosMalos, opciones), { codigo });
  lanza('OPCION_INVALIDA', d, { paso: 0 });
  lanza('OPCION_INVALIDA', d, { corte: NaN });
  lanza('OPCION_INVALIDA', { ...d, focalPx: 0 });
  lanza('MEDIDAS_DISTINTAS', { ...d, disparidad: crearMapa(3, 4) });
  lanza('IMAGEN_INVALIDA', { ...d, imagen: { ancho: 4, alto: 4, datos: new Uint8ClampedArray(3) } });
});

test('corteEnBorde nunca es más permisivo que corte', () => {
  const bordes = crearMascara(21, 21);
  bordes.datos[5 * 21 + 5] = 1;
  const d = datos(21, 21, (x, y) => 10 + 0.5 * y, { bordes });
  // Pendiente 0,5: corte 0,4 la corta entera, también en la celda con borde (corteEnBorde 0,75 por defecto).
  assert.equal(crearMalla(d, { paso: 2, corte: 0.4 }).indices.length, 0);
  assert.equal(crearMalla(d, { paso: 2, corte: 1, corteEnBorde: 5 }).indices.length / 3, 200);
  // Un corteEnBorde menor que corte sigue rigiendo sobre el borde.
  assert.equal(crearMalla(d, { paso: 2, corte: 1, corteEnBorde: 0.25 }).indices.length / 3, 198);
});

test('corte y corteEnBorde: mismo rango que en combinarOpciones', () => {
  const d = datos(4, 4);
  for (const clave of ['corte', 'corteEnBorde']) {
    for (const valor of [0, -1, Infinity, NaN, '1', null]) {
      const esperado = { codigo: 'OPCION_INVALIDA', detalle: { clave } };
      assert.throws(() => crearMalla(d, { [clave]: valor }), esperado, `${clave} ${valor}`);
      assert.throws(() => combinarOpciones({ malla: { [clave]: valor } }), { codigo: 'OPCION_INVALIDA', detalle: { clave: `malla.${clave}` } });
    }
  }
});

test('detalle de OPCION_INVALIDA: { clave }', () => {
  const d = datos(4, 4);
  const casos = [
    [d, { paso: 0 }, 'paso'],
    [{ ...d, focalPx: 0 }, {}, 'focalPx'],
    [{ ...d, cx: NaN }, {}, 'cx'],
    [{ ...d, cy: undefined }, {}, 'cy'],
    [d, null, 'opciones'],
  ];
  for (const crear of [crearMalla, crearNube]) {
    for (const [entrada, opciones, clave] of casos) {
      assert.throws(() => crear(entrada, opciones), { codigo: 'OPCION_INVALIDA', detalle: { clave } });
    }
  }
});

test('sin datos: ErrorProfundidad, no TypeError', () => {
  for (const crear of [crearMalla, crearNube]) {
    for (const entrada of [undefined, null, {}]) {
      assert.throws(() => crear(entrada), { name: 'ErrorProfundidad', codigo: 'IMAGEN_INVALIDA' });
    }
  }
});

test('640 x 480 con paso 2 en menos de 60 ms', t => {
  const d = datos(640, 480, (x, y) => 20 + 10 * Math.sin(x / 40) + 0.02 * y, { bordes: crearMascara(640, 480) });
  crearMalla(d);
  const tiempos = [];
  for (let i = 0; i < 5; i++) {
    const inicio = performance.now();
    crearMalla(d);
    tiempos.push(performance.now() - inicio);
  }
  const mediana = tiempos.sort((a, b) => a - b)[2];
  t.diagnostic(`mediana ${mediana.toFixed(1)} ms`);
  exigirTiempo(t, mediana, 60);
});
