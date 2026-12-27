import test from 'node:test';
import assert from 'node:assert/strict';
import { validarImagen, aGris, redimensionar, medidasParaLado, transponer, mapaAImagen, mascaraAImagen, crearMapa, crearMascara } from '@greenborn/profundidad-3d';
import { crearAzar, texturaSuave } from './ayudas/pares.js';
import { exigirTiempo } from './ayudas/tiempos.js';

const rgba = (ancho, alto, pixel) => {
  const datos = new Uint8ClampedArray(4 * ancho * alto);
  for (let i = 0; i < datos.length; i++) datos[i] = pixel(i);
  return { ancho, alto, datos };
};
const codigo = esperado => e => e.codigo === esperado;

test('gris de los colores primarios, blanco y negro', () => {
  const colores = [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0, 255];
  const g = aGris({ ancho: 5, alto: 1, datos: new Uint8ClampedArray(colores) });
  assert.ok(g.datos instanceof Uint8Array);
  assert.deepEqual([...g.datos], [76, 150, 29, 255, 0]);
  assert.throws(() => aGris(texturaSuave(4, 4)), codigo('IMAGEN_INVALIDA'));
});

test('validarImagen rechaza largos, tipos y medidas incorrectos', () => {
  validarImagen(rgba(3, 2, () => 0), 'a');
  validarImagen(texturaSuave(3, 2), 'a');
  const malas = [null, undefined, {}, { ancho: 2, alto: 2 },
    { ancho: 2, alto: 2, datos: new Uint8ClampedArray(15) },
    { ancho: 2, alto: 2, datos: new Uint8Array(5) },
    { ancho: 2, alto: 2, datos: new Array(16).fill(0) },
    { ancho: 2, alto: 2, datos: new Float32Array(4) },
    { ancho: 0, alto: 2, datos: new Uint8Array(0) },
    { ancho: 1.5, alto: 2, datos: new Uint8Array(3) }];
  for (const mala of malas) {
    assert.throws(() => validarImagen(mala, 'izquierda'), e => e.codigo === 'IMAGEN_INVALIDA' && e.message.includes('izquierda'));
  }
});

test('reducir o ampliar una imagen constante la deja constante', () => {
  const color = [137, 3, 251, 200];
  const imagen = rgba(101, 67, i => color[i % 4]);
  for (const [a, b] of [[33, 20], [7, 7], [1, 1], [250, 130], [33, 130]]) {
    const r = redimensionar(imagen, a, b);
    assert.equal(r.datos.length, 4 * a * b);
    assert.ok(r.datos instanceof Uint8ClampedArray);
    assert.ok(r.datos.every((v, i) => v === color[i % 4]), `${a} x ${b}`);
  }
});

test('reducir a la mitad equivale al promedio de 2 x 2', () => {
  const g = texturaSuave(64, 48);
  const r = redimensionar(g, 32, 24);
  assert.ok(r.datos instanceof Uint8Array);
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 32; x++) {
      const p = 2 * y * 64 + 2 * x;
      assert.equal(r.datos[y * 32 + x], Math.round((g.datos[p] + g.datos[p + 1] + g.datos[p + 64] + g.datos[p + 65]) / 4));
    }
  }
});

test('reducción no entera usa pesos fraccionarios; ampliación es bilineal', () => {
  const g = (datos, ancho) => ({ ancho, alto: 1, datos: new Uint8Array(datos) });
  assert.deepEqual([...redimensionar(g([0, 90, 180], 3), 2, 1).datos], [30, 150]);
  assert.deepEqual([...redimensionar(g([0, 100], 2), 4, 1).datos], [0, 25, 75, 100]);
  const igual = g([1, 2, 3], 3), copia = redimensionar(igual, 3, 1);
  assert.deepEqual(copia, igual);
  assert.notEqual(copia.datos, igual.datos);
  assert.throws(() => redimensionar(igual, 0, 1), codigo('IMAGEN_INVALIDA'));
});

test('medidasParaLado nunca amplía', () => {
  assert.deepEqual(medidasParaLado(1920, 1080, 640), { ancho: 640, alto: 360, escala: 1 / 3 });
  assert.deepEqual(medidasParaLado(1080, 1920, 640), { ancho: 360, alto: 640, escala: 1 / 3 });
  assert.deepEqual(medidasParaLado(320, 200, 640), { ancho: 320, alto: 200, escala: 1 });
  assert.equal(medidasParaLado(10000, 2, 640).alto, 1);
  assert.throws(() => medidasParaLado(10, 10, 0), codigo('OPCION_INVALIDA'));
  assert.throws(() => medidasParaLado(10, undefined, 5), codigo('IMAGEN_INVALIDA'));
});

test('transponer dos veces es la identidad en las cuatro clases', () => {
  const azar = crearAzar(3);
  const mapa = crearMapa(5, 3);
  mapa.datos.forEach((_, i) => { if (i % 4 !== 0) mapa.datos[i] = azar(); });
  const mascara = crearMascara(5, 3);
  mascara.datos.forEach((_, i) => { mascara.datos[i] = i % 3 === 0 ? 1 : 0; });
  for (const x of [rgba(5, 3, i => i), texturaSuave(5, 3), mapa, mascara]) {
    const t = transponer(x);
    assert.equal(t.ancho, 3);
    assert.equal(t.alto, 5);
    assert.equal(t.datos.constructor, x.datos.constructor);
    assert.deepEqual(transponer(t), x);
  }
  // El píxel (x, y) pasa a (y, x).
  assert.deepEqual([...transponer(rgba(2, 2, i => i)).datos.subarray(4, 8)], [8, 9, 10, 11]);
});

test('mapaAImagen: NaN e infinitos con alfa 0, paletas e inversión', () => {
  const mapa = { ancho: 4, alto: 1, datos: new Float32Array([0, NaN, 10, Infinity]) };
  const g = mapaAImagen(mapa, { minimo: 0, maximo: 10, paleta: 'gris' });
  assert.deepEqual([...g.datos], [0, 0, 0, 255, 0, 0, 0, 0, 255, 255, 255, 255, 0, 0, 0, 0]);
  assert.equal(mapaAImagen(mapa, { minimo: 0, maximo: 10, paleta: 'gris', invertir: true }).datos[0], 255);
  const t = mapaAImagen({ ancho: 2, alto: 1, datos: new Float32Array([2, 9]) }, { minimo: 0, maximo: 10 });
  assert.ok(t.datos[2] > t.datos[0], 'turbo: la zona baja es azulada');
  assert.ok(t.datos[4] > t.datos[6], 'turbo: la zona alta es rojiza');
});

test('mapaAImagen usa los percentiles 2 y 98 cuando no se dan límites', () => {
  const mapa = crearMapa(101, 1);
  for (let i = 0; i <= 100; i++) mapa.datos[i] = i;
  const g = mapaAImagen(mapa, { paleta: 'gris' });
  assert.equal(g.datos[4 * 2], 0);
  assert.equal(g.datos[4 * 98], 255);
  assert.equal(g.datos[4 * 50], 128);
});

test('mapa todo inválido o constante no divide por cero', () => {
  assert.ok(mapaAImagen(crearMapa(3, 3)).datos.every(v => v === 0));
  const c = mapaAImagen(crearMapa(3, 3, 5), { paleta: 'gris' });
  assert.ok(c.datos.every((v, i) => v === (i % 4 === 3 ? 255 : 128)));
  assert.throws(() => mapaAImagen(crearMapa(2, 2), { paleta: 'otra' }), codigo('OPCION_INVALIDA'));
  assert.throws(() => mapaAImagen(crearMapa(2, 2), { minimo: 2, maximo: 1 }), codigo('OPCION_INVALIDA'));
});

test('mascaraAImagen', () => {
  const m = { ancho: 2, alto: 1, datos: new Uint8Array([1, 0]) };
  assert.deepEqual([...mascaraAImagen(m).datos], [255, 255, 255, 255, 0, 0, 0, 0]);
  assert.deepEqual([...mascaraAImagen(m, { color: 0x102030, fondo: 0x405060 }).datos], [16, 32, 48, 255, 64, 80, 96, 255]);
  assert.throws(() => mascaraAImagen(m, { color: -1 }), codigo('OPCION_INVALIDA'));
});

test('rendimiento: 1920 x 1080 a 640 en menos de 60 ms', t => {
  const imagen = rgba(1920, 1080, i => (i * 31) & 255);
  const { ancho, alto } = medidasParaLado(1920, 1080, 640);
  redimensionar(imagen, ancho, alto); // calentamiento
  const tiempos = [];
  for (let i = 0; i < 5; i++) {
    const inicio = performance.now();
    redimensionar(imagen, ancho, alto);
    tiempos.push(performance.now() - inicio);
  }
  tiempos.sort((a, b) => a - b);
  t.diagnostic(`mediana RGBA: ${tiempos[2].toFixed(1)} ms`);
  exigirTiempo(t, tiempos[2], 60);
});
