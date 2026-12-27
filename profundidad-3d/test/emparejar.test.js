import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { detectarEsquinas, describir, emparejar, analizarDesplazamiento } from '../src/registro/index.js';
import { parDesplazado, texturaSuave } from './ayudas/pares.js';
import { exigirTiempo } from './ayudas/tiempos.js';

const ANCHO = 640, ALTO = 480;

// Fracción de pares a menos de `tolerancia` px de la posición verdadera en la derecha.
function aciertos(pares, verdad, tolerancia) {
  let bien = 0;
  for (let k = 0; k < pares.length; k += 4) {
    const [x, y] = verdad(pares[k], pares[k + 1]);
    if (Math.hypot(pares[k + 2] - x, pares[k + 3] - y) < tolerancia) bien++;
  }
  return { bien, total: pares.length / 4, fraccion: bien / (pares.length / 4) };
}

const conExposicion = (g, f) => ({ ancho: g.ancho, alto: g.alto, datos: g.datos.map(v => Math.min(255, Math.round(v * f))) });

// Gira el contenido alrededor del centro, por muestreo bilineal inverso.
function girar(g, grados) {
  const { ancho, alto, datos } = g, a = grados * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const cx = (ancho - 1) / 2, cy = (alto - 1) / 2, salida = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const u = c * (x - cx) + s * (y - cy) + cx, v = -s * (x - cx) + c * (y - cy) + cy;
      if (u < 0 || v < 0 || u >= ancho - 1 || v >= alto - 1) continue;
      const i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, p = j * ancho + i;
      salida[y * ancho + x] = Math.round((datos[p] * (1 - fx) + datos[p + 1] * fx) * (1 - fy)
        + (datos[p + ancho] * (1 - fx) + datos[p + ancho + 1] * fx) * fy);
    }
  }
  return { imagen: { ancho, alto, datos: salida }, verdad: (x, y) => [c * (x - cx) - s * (y - cy) + cx, s * (x - cx) + c * (y - cy) + cy] };
}

const base = parDesplazado({ ancho: ANCHO, alto: ALTO, disparidadDe: () => 23 });
const paresBase = emparejar(base.izquierda, base.derecha);

test('esquinas: dentro del margen, sin pasar el máximo, subpíxel; 8 palabras por descriptor', () => {
  const e = detectarEsquinas(base.izquierda, { maximo: 500 });
  assert.ok(e.cantidad > 300 && e.cantidad <= 500, `cantidad ${e.cantidad}`);
  for (let i = 0; i < e.cantidad; i++) {
    assert.ok(e.x[i] >= 19.5 && e.x[i] <= ANCHO - 20.5 && e.y[i] >= 19.5 && e.y[i] <= ALTO - 20.5);
  }
  assert.ok(e.x.some(v => !Number.isInteger(v)));
  assert.equal(describir(base.izquierda, e).length, 8 * e.cantidad);
});

test('esquinas: una zona oscura del 10 % recibe su parte aunque haya más contraste alrededor', t => {
  const g = texturaSuave(ANCHO, ALTO), dentro = (x, y) => x >= 80 && x < 280 && y >= 160 && y < 320;
  // La zona conserva la textura con un cuarto del contraste.
  const datos = g.datos.map((v, i) => (dentro(i % ANCHO, Math.floor(i / ANCHO)) ? Math.round(v / 4) : v));
  const e = detectarEsquinas({ ancho: ANCHO, alto: ALTO, datos });
  let n = 0;
  for (let i = 0; i < e.cantidad; i++) if (dentro(e.x[i], e.y[i])) n++;
  t.diagnostic(`${n} de ${e.cantidad} esquinas en la zona oscura`);
  assert.ok(n >= 0.06 * e.cantidad, `${n} de ${e.cantidad}`);
});

test('desplazamiento uniforme: 95 % de los pares con error menor que 1 px', t => {
  const r = aciertos(paresBase, (x, y) => [x - 23, y], 1);
  t.diagnostic(`${r.bien}/${r.total} = ${(100 * r.fraccion).toFixed(1)} %`);
  assert.ok(r.total >= 500);
  assert.ok(r.fraccion >= 0.95);
});

test('imagen girada 10 grados: 85 % de pares correctos y al menos 100', t => {
  const { imagen, verdad } = girar(base.izquierda, 10);
  const r = aciertos(emparejar(base.izquierda, imagen), verdad, 2);
  t.diagnostic(`${r.bien}/${r.total} = ${(100 * r.fraccion).toFixed(1)} %`);
  assert.ok(r.bien >= 100);
  assert.ok(r.fraccion >= 0.85);
});

test('exposición por 1,2: al menos 80 % de los pares del caso base', t => {
  const r = aciertos(emparejar(base.izquierda, conExposicion(base.derecha, 1.2)), (x, y) => [x - 23, y], 1);
  t.diagnostic(`${r.total} pares contra ${paresBase.length / 4} del base, ${(100 * r.fraccion).toFixed(1)} % correctos`);
  assert.ok(r.total >= 0.8 * paresBase.length / 4);
  assert.ok(r.fraccion >= 0.95);
});

test('imagen lisa o diminuta: 0 pares sin error', () => {
  const lisa = { ancho: ANCHO, alto: ALTO, datos: new Uint8Array(ANCHO * ALTO).fill(128) };
  assert.equal(emparejar(lisa, lisa).length, 0);
  assert.equal(emparejar(lisa, base.derecha).length, 0);
  const chica = texturaSuave(30, 30);
  assert.equal(emparejar(chica, chica).length, 0);
});

test('mismo resultado bit a bit y entradas intactas; imagen inválida', () => {
  const copia = base.izquierda.datos.slice();
  assert.deepEqual(emparejar(base.izquierda, base.derecha), paresBase);
  assert.deepEqual(base.izquierda.datos, copia);
  assert.throws(() => detectarEsquinas({ ancho: 100, alto: 100, datos: new Uint8Array(10) }), e => e.codigo === 'IMAGEN_INVALIDA');
});

// Pares con desplazamiento (xi - xd, yi - yd) dado.
const paresCon = desplazamientos => Float64Array.from(desplazamientos.flatMap(([dx, dy], i) => [100 + i, 100, 100 + i - dx, 100 - dy]));

test('analizarDesplazamiento: cuatro sentidos, caso ambiguo y sin pares', () => {
  for (const [d, eje, invertido] of [[[12, 1], 'horizontal', false], [[-12, 1], 'horizontal', true],
    [[1, 12], 'vertical', false], [[1, -12], 'vertical', true]]) {
    const r = analizarDesplazamiento(paresCon(Array(20).fill(d)));
    assert.deepEqual(r, { eje, invertido, ambiguo: false, medianaX: d[0], medianaY: d[1] });
  }
  const mezclados = Array.from({ length: 21 }, (_, i) => [i - 8, 0]);
  assert.equal(analizarDesplazamiento(paresCon(mezclados)).ambiguo, true);
  assert.throws(() => analizarDesplazamiento(new Float64Array(0)), e => e.codigo === 'POCAS_COINCIDENCIAS');
});

test('rendimiento: 640 x 480 con 1.500 puntos en menos de 350 ms', t => {
  emparejar(base.izquierda, base.derecha);
  const tiempos = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    emparejar(base.izquierda, base.derecha);
    tiempos.push(performance.now() - t0);
  }
  tiempos.sort((a, b) => a - b);
  const e = detectarEsquinas(base.izquierda);
  t.diagnostic(`mediana ${tiempos[2].toFixed(0)} ms; esquinas ${e.cantidad}; pares ${paresBase.length / 4}`);
  exigirTiempo(t, tiempos[2], 350);
});

test('argumentos ausentes o inválidos: ErrorProfundidad con la forma común de detalle', () => {
  const gris = { ancho: 100, alto: 100, datos: new Uint8Array(10000) };
  const clave = esperada => e => e.codigo === 'OPCION_INVALIDA' && e.detalle.clave === esperada;
  assert.throws(() => describir(gris), clave('esquinas'));
  assert.throws(() => analizarDesplazamiento(), clave('pares'));
  assert.throws(() => emparejar(gris, gris, { razon: 0 }), clave('razon'));
  assert.throws(() => emparejar(gris, gris, { distanciaMaxima: -1 }), clave('distanciaMaxima'));
  assert.throws(() => detectarEsquinas(gris, { celda: 0 }), clave('celda'));
  assert.throws(() => analizarDesplazamiento(new Float64Array(0)),
    e => e.codigo === 'POCAS_COINCIDENCIAS' && e.detalle.cantidad === 0 && e.detalle.minimo === 1);
});
