import test from 'node:test';
import assert from 'node:assert/strict';
import { suavizar, gradiente, detectarBordes, umbralesAutomaticos } from '@greenborn/profundidad-3d/bordes';
import { exigirTiempo } from './ayudas/tiempos.js';

// Las imágenes se arman acá, sin depender de las utilidades de imagen de otras tareas.
function gris(ancho, alto, f) {
  const datos = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y++) for (let x = 0; x < ancho; x++) datos[y * ancho + x] = f(x, y);
  return { ancho, alto, datos };
}
function puntos({ ancho, datos }) {
  const lista = [];
  for (let i = 0; i < datos.length; i++) if (datos[i]) lista.push([i % ancho, Math.floor(i / ancho)]);
  return lista;
}
const codigo = c => e => e.codigo === c;

for (const sigma of [0, 1, 2]) {
  test(`escalón vertical y horizontal: línea continua de 1 px (sigma ${sigma})`, () => {
    for (const vertical of [true, false]) {
      const img = gris(80, 60, (x, y) => ((vertical ? x : y) < 31 ? 50 : 200));
      const lista = puntos(detectarBordes(img, { sigma }).bordes);
      const largo = vertical ? 60 : 80;
      assert.equal(lista.length, largo - 4);
      assert.equal(new Set(lista.map(p => p[vertical ? 1 : 0])).size, largo - 4);
      assert.equal(new Set(lista.map(p => p[vertical ? 0 : 1])).size, 1);
      assert.ok(Math.abs(lista[0][vertical ? 0 : 1] - 30.5) <= 1);
    }
  });

  test(`escalón a 45°, en los dos sentidos: línea continua de 1 px (sigma ${sigma})`, () => {
    for (const signo of [1, -1]) {
      const img = gris(80, 80, (x, y) => (x + signo * y < (signo === 1 ? 80 : 0) ? 50 : 200));
      // Junto a las esquinas el borde replicado dobla la diagonal: se mide a más de radio + 2 px del contorno.
      const margen = Math.ceil(3 * sigma) + 2;
      const lista = puntos(detectarBordes(img, { sigma }).bordes).filter(([, y]) => y >= margen && y < 80 - margen);
      // Una fila, un píxel; filas consecutivas a una columna de distancia.
      assert.equal(lista.length, 80 - 2 * margen);
      for (let k = 0; k < lista.length; k++) {
        const [x, y] = lista[k];
        assert.equal(y, k + margen);
        assert.ok(Math.abs(x + signo * y - (signo === 1 ? 79.5 : -0.5)) / Math.SQRT2 <= 1, `(${x}, ${y})`);
        if (k > 0) assert.equal(Math.abs(x - lista[k - 1][0]), 1);
      }
    }
  });
}

test('círculo de radio 60: 95 % de los bordes a menos de 1,5 px', () => {
  const img = gris(200, 200, (x, y) => (Math.hypot(x - 100, y - 100) <= 60 ? 200 : 50));
  const lista = puntos(detectarBordes(img).bordes);
  const cerca = lista.filter(([x, y]) => Math.abs(Math.hypot(x - 100, y - 100) - 60) < 1.5).length;
  console.log(`círculo: ${lista.length} píxeles de borde, ${((100 * cerca) / lista.length).toFixed(1)} % a menos de 1,5 px`);
  assert.ok(lista.length > 300);
  assert.ok(cerca / lista.length >= 0.95);
});

test('imagen constante: ningún borde, ni con umbrales en cero', () => {
  for (const valor of [0, 137, 255]) {
    assert.equal(puntos(detectarBordes(gris(64, 48, () => valor)).bordes).length, 0);
    assert.equal(puntos(detectarBordes(gris(64, 48, () => valor), { umbralBajo: 0, umbralAlto: 0 }).bordes).length, 0);
  }
});

test('histéresis: el borde débil conectado a uno fuerte queda y el aislado no', () => {
  // Columna 30: fuerte arriba y débil abajo, con transición gradual (sin borde horizontal). Columna 90: siempre débil.
  const contraste = y => Math.min(100, Math.max(20, 100 - 2 * (y - 20)));
  const img = gris(120, 100, (x, y) => (x < 30 ? 50 : 50 + contraste(y) + (x >= 90 ? 20 : 0)));
  const { bordes, magnitud } = detectarBordes(img, { sigma: 1, umbralBajo: 25, umbralAlto: 100 });
  const debil = magnitud.datos[80 * 120 + 30];
  assert.ok(debil >= 25 && debil < 100, `magnitud débil ${debil}`);
  assert.equal(bordes.datos[80 * 120 + 29] + bordes.datos[80 * 120 + 30], 1);
  assert.ok(magnitud.datos[80 * 120 + 90] >= 25);
  assert.equal(puntos(bordes).filter(([x]) => Math.abs(x - 89.5) <= 1).length, 0);
});

test('sumar 20 a toda la imagen no cambia el resultado', () => {
  let s = 7;
  const azar = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) % 7;
  const base = gris(160, 120, (x, y) => 40 + azar() + (x > 50 ? 60 : 0) + (x + y > 150 ? 40 : 0) + (Math.hypot(x - 90, y - 60) < 30 ? 70 : 0));
  const mas = { ...base, datos: base.datos.map(v => v + 20) };
  for (const sigma of [0, 1, 1.7]) {
    const a = detectarBordes(base, { sigma }).bordes;
    assert.ok(puntos(a).length > 100);
    assert.deepEqual(a.datos, detectarBordes(mas, { sigma }).bordes.datos);
  }
});

test('el contorno de 2 px no produce bordes y la entrada no se modifica', () => {
  let s = 3;
  const img = gris(50, 40, () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 24);
  const copia = img.datos.slice();
  const lista = puntos(detectarBordes(img).bordes);
  assert.ok(lista.length > 0);
  assert.ok(lista.every(([x, y]) => x >= 2 && y >= 2 && x < 48 && y < 38));
  assert.deepEqual(img.datos, copia);
  assert.equal(puntos(detectarBordes(gris(3, 3, x => x * 100)).bordes).length, 0);
});

test('suavizar: sigma 0 copia, borde replicado y constante intacta', () => {
  const img = gris(9, 5, (x, y) => x * 20 + y);
  assert.deepEqual([...suavizar(img, 0).datos], [...img.datos]);
  assert.ok(suavizar(gris(5, 5, () => 90), 3).datos.every(v => Math.abs(v - 90) < 1e-4));
  const s = suavizar(img, 1);
  assert.ok(s.datos[0] > 0 && s.datos[0] < 20);
});

test('gradiente: Sobel sin normalizar y magnitud L2', () => {
  const { gx, gy, magnitud } = gradiente({ ancho: 5, alto: 5, datos: Float32Array.from(gris(5, 5, x => (x < 2 ? 0 : 255)).datos) });
  assert.equal(gx.datos[12], 1020);
  assert.equal(gy.datos[12], 0);
  assert.equal(magnitud.datos[12], 1020);
});

test('umbralesAutomaticos deja la fracción pedida por encima', () => {
  const magnitud = { ancho: 101, alto: 10, datos: Float32Array.from({ length: 1010 }, (_, i) => (i < 1000 ? (i * 7) % 1000 : NaN)) };
  for (const fraccion of [0.1, 0.25]) {
    const u = umbralesAutomaticos(magnitud, { fraccion });
    assert.equal(magnitud.datos.filter(v => v > u.umbralAlto).length, 1000 * fraccion);
    assert.equal(u.umbralBajo, 0.4 * u.umbralAlto);
  }
});

test('entradas y opciones inválidas lanzan error', () => {
  const img = gris(20, 20, () => 0);
  assert.throws(() => detectarBordes(img, { umbralBajo: 101, umbralAlto: 100 }), codigo('OPCION_INVALIDA'));
  assert.throws(() => detectarBordes(img, { sigma: -1 }), codigo('OPCION_INVALIDA'));
  assert.throws(() => detectarBordes({ ancho: 20, alto: 20, datos: new Uint8Array(10) }), codigo('IMAGEN_INVALIDA'));
  assert.throws(() => detectarBordes(null), codigo('IMAGEN_INVALIDA'));
  assert.throws(() => umbralesAutomaticos({ ...img, datos: new Float32Array(400) }, { fraccion: 0 }), codigo('OPCION_INVALIDA'));
});

test('640 x 480 en menos de 60 ms (mediana de 5 tras calentamiento)', t => {
  let s = 11;
  const img = gris(640, 480, (x, y) => ((Math.floor(x / 37) + Math.floor(y / 29)) % 2) * 90 + 60 + ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 29));
  detectarBordes(img);
  const tiempos = [];
  for (let i = 0; i < 5; i++) {
    const t = performance.now();
    detectarBordes(img);
    tiempos.push(performance.now() - t);
  }
  tiempos.sort((a, b) => a - b);
  console.log(`Canny 640 x 480: ${tiempos[2].toFixed(1)} ms`);
  exigirTiempo(t, tiempos[2], 60);
});
