import test from 'node:test';
import assert from 'node:assert/strict';
import { rellenarHuecos, medianaGuiada } from '../src/estereo/refinado.js';
import { crearAzar, texturaSuave } from './ayudas/pares.js';
import { exigirTiempo } from './ayudas/tiempos.js';

const N = NaN;
const mapa = (ancho, alto, valores) => ({ ancho, alto, datos: Float32Array.from(valores) });
const mascara = (ancho, alto, valores) => ({ ancho, alto, datos: Uint8Array.from(valores) });
const lista = m => Array.from(m.datos);

test('el hueco toma la menor disparidad de sus extremos', () => {
  assert.deepEqual(lista(rellenarHuecos(mapa(5, 1, [10, N, N, N, 20]))), [10, 10, 10, 10, 20]);
  assert.deepEqual(lista(rellenarHuecos(mapa(5, 1, [20, N, N, N, 10]))), [20, 10, 10, 10, 10]);
});

test('con un borde intermedio cada lado toma su extremo', () => {
  const d = mapa(7, 1, [10, N, N, N, N, N, 20]);
  const r = rellenarHuecos(d, { bordes: mascara(7, 1, [0, 0, 0, 1, 0, 0, 0]) });
  assert.deepEqual(lista(r), [10, 10, 10, 10, 20, 20, 20]);
  // Dos píxeles contiguos (borde en escalera) cuentan como un solo borde.
  const s = rellenarHuecos(d, { bordes: mascara(7, 1, [0, 0, 1, 1, 0, 0, 0]) });
  assert.deepEqual(lista(s), [10, 10, 10, 10, 20, 20, 20]);
});

test('con dos bordes o extremos parecidos se usa el mínimo', () => {
  const dos = rellenarHuecos(mapa(7, 1, [10, N, N, N, N, N, 20]), { bordes: mascara(7, 1, [0, 1, 0, 0, 0, 1, 0]) });
  assert.deepEqual(lista(dos), [10, 10, 10, 10, 10, 10, 20]);
  const parecidos = rellenarHuecos(mapa(5, 1, [10, N, N, N, 10.5]), { bordes: mascara(5, 1, [0, 0, 1, 0, 0]) });
  assert.deepEqual(lista(parecidos), [10, 10, 10, 10, 10.5]);
});

test('huecos contra los márgenes y filas inválidas siguen en NaN', () => {
  const r = rellenarHuecos(mapa(5, 3, [N, N, 5, N, N, N, N, N, N, N, N, 4, N, 6, N]));
  assert.deepEqual(lista(r), [N, N, 5, N, N, N, N, N, N, N, N, 4, 4, 6, N]);
});

test('la mediana elimina un píxel suelto y conserva un escalón que coincide con el gris', () => {
  const ancho = 20, alto = 12;
  const d = mapa(ancho, alto, Array.from({ length: ancho * alto }, (_, i) => (i % ancho < 10 ? 5 : 15)));
  const gris = { ancho, alto, datos: Uint8Array.from({ length: ancho * alto }, (_, i) => (i % ancho < 10 ? 50 : 200)) };
  const escalon = lista(d);
  assert.deepEqual(lista(medianaGuiada(d, gris)), escalon);
  d.datos[5 * ancho + 4] = 40;
  assert.deepEqual(lista(medianaGuiada(d, gris)), escalon);
});

test('la mediana coincide con la de referencia y respeta los inválidos', () => {
  const ancho = 31, alto = 23, radio = 2, sigmaColor = 12, azar = crearAzar(5);
  const d = mapa(ancho, alto, Array.from({ length: ancho * alto }, () => (azar() < 0.2 ? N : Math.floor(azar() * 12) * 0.75)));
  const gris = texturaSuave(ancho, alto, 3);
  const r = medianaGuiada(d, gris, { radio, sigmaColor });
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x;
      let esperado = d.datos[i];
      if (!Number.isNaN(esperado)) {
        const ventana = [];
        for (let yy = Math.max(0, y - radio); yy <= Math.min(alto - 1, y + radio); yy++) {
          for (let xx = Math.max(0, x - radio); xx <= Math.min(ancho - 1, x + radio); xx++) {
            const j = yy * ancho + xx;
            if (!Number.isNaN(d.datos[j])) ventana.push([d.datos[j], Math.exp(-Math.abs(gris.datos[j] - gris.datos[i]) / sigmaColor)]);
          }
        }
        ventana.sort((a, b) => a[0] - b[0]);
        if (ventana.at(-1)[0] - ventana[0][0] >= 1) {
          const total = ventana.reduce((s, p) => s + p[1], 0);
          let suma = 0;
          esperado = ventana.find(p => (suma += p[1]) >= total / 2 - 1e-12)[0];
        }
      }
      assert.equal(r.datos[i], esperado, `(${x}, ${y})`);
    }
  }
});

test('no modifican las entradas', () => {
  const d = mapa(5, 1, [10, N, 30, N, 20]);
  const gris = { ancho: 5, alto: 1, datos: Uint8Array.from([1, 2, 3, 4, 5]) };
  const bordes = mascara(5, 1, [0, 1, 0, 0, 0]);
  rellenarHuecos(d, { bordes });
  medianaGuiada(d, gris);
  assert.deepEqual(lista(d), [10, N, 30, N, 20]);
  assert.deepEqual(lista(gris), [1, 2, 3, 4, 5]);
  assert.deepEqual(lista(bordes), [0, 1, 0, 0, 0]);
});

test('entradas inválidas', () => {
  const d = mapa(2, 1, [1, 2]), gris = { ancho: 2, alto: 1, datos: new Uint8Array(2) };
  assert.throws(() => rellenarHuecos({ ancho: 3, alto: 1, datos: new Float32Array(2) }), { codigo: 'IMAGEN_INVALIDA' });
  assert.throws(() => rellenarHuecos(d, { bordes: mascara(1, 1, [0]) }), { codigo: 'MEDIDAS_DISTINTAS' });
  assert.throws(() => medianaGuiada(d, { ancho: 1, alto: 1, datos: new Uint8Array(1) }), { codigo: 'MEDIDAS_DISTINTAS' });
  assert.throws(() => medianaGuiada(d, gris, { radio: 0 }), { codigo: 'OPCION_INVALIDA' });
  assert.throws(() => medianaGuiada(d, gris, { sigmaColor: 0 }), { codigo: 'OPCION_INVALIDA' });
});

// Presupuesto: 350 ms por función a 640 x 480. Dos casos: ruido por píxel (peor caso de la mediana) y escalones con huecos.
test('rendimiento a 640 x 480', t => {
  const ancho = 640, alto = 480, azar = crearAzar(9), gris = texturaSuave(ancho, alto, 2);
  const bordes = mascara(ancho, alto, Array.from({ length: ancho * alto }, () => (azar() < 0.05 ? 1 : 0)));
  const casos = {
    ruido: () => (azar() < 0.3 ? N : azar() * 64),
    escalones: (_, i) => (azar() < 0.1 ? N : 10 + Math.floor((i % ancho) / 80) * 4 + azar() * 0.3),
  };
  for (const [nombre, valor] of Object.entries(casos)) {
    const d = mapa(ancho, alto, Array.from({ length: ancho * alto }, valor));
    const medir = funcion => {
      funcion();
      const tiempos = [];
      for (let k = 0; k < 5; k++) {
        const inicio = performance.now();
        funcion();
        tiempos.push(performance.now() - inicio);
      }
      return tiempos.sort((a, b) => a - b)[2];
    };
    const relleno = medir(() => rellenarHuecos(d, { bordes }));
    const mediana = medir(() => medianaGuiada(d, gris));
    t.diagnostic(`${nombre}: rellenarHuecos ${relleno.toFixed(1)} ms, medianaGuiada ${mediana.toFixed(1)} ms`);
    exigirTiempo(t, relleno, 350);
    exigirTiempo(t, mediana, 350);
  }
});
