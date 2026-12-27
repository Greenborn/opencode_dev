import test from 'node:test';
import assert from 'node:assert/strict';
import { estimarRectificacion, rectificacionIdentidad, rectificar, rangoDisparidad, aplicarHomografia, invertirHomografia, escalarHomografia } from '@greenborn/profundidad-3d/registro';
import { VARIANTES_PRUEBA, puntosProyectados, texturaSuave, crearAzar } from './ayudas/pares.js';
import { exigirTiempo } from './ayudas/tiempos.js';

const ordenar = v => Float64Array.from(v).sort();
const p99 = v => ordenar(v)[Math.round(0.99 * (v.length - 1))];
const aplicar = (H, x, y) => { const s = [0, 0]; aplicarHomografia(H, x, y, s); return s; };
/** Error vertical y disparidad rectificada de cada punto sin ruido. */
function medir(limpios, r) {
  const vertical = [], disparidad = [];
  for (let i = 0; i < limpios.length; i += 4) {
    const a = aplicar(r.HI, limpios[i], limpios[i + 1]), b = aplicar(r.HD, limpios[i + 2], limpios[i + 3]);
    vertical.push(Math.abs(a[1] - b[1]));
    disparidad.push(a[0] - b[0]);
  }
  return { vertical, disparidad };
}
const semillas = [1, 2, 3, 4, 5];
const codigo = c => e => e.codigo === c;

// Una focal dada por el usuario se respeta aunque esté mal. Con ella fija, un giro fuerte y 25 % menos de focal dejan
// 1,6 px aun con pares perfectos: es límite del modelo, no del ajuste, y tiene su propio tope (T05 del plan).
const topeDe = (nombre, factor, tope) => (nombre === 'fuerte' && factor === 0.75 ? 2 : tope);

for (const [nombre, variante] of Object.entries(VARIANTES_PRUEBA)) {
  for (const [caso, factor, plano, topeGeneral] of [['focal correcta', 1, false, 1], ['focal 25 % corta', 0.75, false, 1.5],
    ['focal 25 % larga', 1.25, false, 1.5], ['un solo plano', 1, true, 1]]) {
    const tope = topeDe(nombre, factor, topeGeneral);
    test(`${nombre}, ${caso}: p99 del error vertical real <= ${tope} px`, t => {
      let peor = 0;
      for (const semilla of semillas) {
        const par = puntosProyectados({ ...variante, ruido: 0.3, falsos: 0.2, plano, semilla });
        const r = estimarRectificacion(par.pares, { ancho: par.ancho, alto: par.alto, focalPx: par.focalPx * factor });
        assert.equal(r.focalPx, par.focalPx * factor);
        peor = Math.max(peor, p99(medir(par.limpios, r).vertical));
      }
      t.diagnostic(`peor p99 de ${semillas.length} semillas: ${peor.toFixed(3)} px`);
      assert.ok(peor <= tope, `p99 = ${peor}`);
    });
  }
}

// focalPx null: la asumida es 640 y la verdadera, otra.
for (const [nombre, variante] of Object.entries(VARIANTES_PRUEBA)) {
  for (const plano of [false, true]) {
    test(`${nombre}, focal desconocida${plano ? ', un solo plano' : ''}: p99 del error vertical real <= 1 px`, t => {
      let peor = 0;
      for (const focalPx of [480, 640, 853]) {
        for (const semilla of semillas) {
          const par = puntosProyectados({ ...variante, ruido: 0.3, falsos: 0.2, plano, focalPx, semilla });
          const r = estimarRectificacion(par.pares, { ancho: par.ancho, alto: par.alto, focalPx: null });
          assert.ok(r.focalPx > 320 && r.focalPx < 1280, `focal ${r.focalPx}`);
          assert.equal(r.parametros.length, 6);
          peor = Math.max(peor, p99(medir(par.limpios, r).vertical));
        }
      }
      t.diagnostic(`peor p99 de 3 focales y ${semillas.length} semillas: ${peor.toFixed(3)} px`);
      assert.ok(peor <= 1, `p99 = ${peor}`);
    });
  }
}

test('focal desconocida: la recupera con giro fuerte y conserva la asumida sin giro', () => {
  for (const focalPx of [480, 853]) {
    const par = puntosProyectados({ ...VARIANTES_PRUEBA.fuerte, ruido: 0.3, falsos: 0.2, focalPx });
    const r = estimarRectificacion(par.pares, { ...par, focalPx: null });
    assert.ok(Math.abs(r.focalPx / focalPx - 1) < 0.05, `${r.focalPx} en lugar de ${focalPx}`);
  }
  // Lo que los pares no determinan no se toca: igual que con la asumida dada.
  for (const caso of [{}, VARIANTES_PRUEBA.giro, { ...VARIANTES_PRUEBA.giro, plano: true }]) {
    const { pares } = puntosProyectados({ ...caso, ruido: 0.3, falsos: 0.2, focalPx: 480 });
    const camara = { ancho: 640, alto: 480 };
    assert.deepEqual(estimarRectificacion(pares, { ...camara, focalPx: null }), estimarRectificacion(pares, { ...camara, focalPx: 640 }));
  }
});

test('pares perfectos y alineados: sin efecto visible', () => {
  const par = puntosProyectados();
  const r = estimarRectificacion(par.pares, par);
  assert.ok(Math.max(...medir(par.limpios, r).vertical) < 0.05);
  assert.equal(r.inliers.length, par.pares.length);
  assert.ok(r.errorP50 <= r.errorP90 && r.errorP90 < 0.05);
  for (let i = 0; i < par.limpios.length; i += 4) {
    const a = aplicar(r.HI, par.limpios[i], par.limpios[i + 1]);
    assert.ok(Math.hypot(a[0] - par.limpios[i], a[1] - par.limpios[i + 1]) < 0.05);
  }
});

test('el centro queda en el centro y el punto principal acompaña', () => {
  const par = puntosProyectados({ ...VARIANTES_PRUEBA.fuerte, ruido: 0.3, falsos: 0.2 });
  const r = estimarRectificacion(par.pares, par);
  const c = aplicar(r.HI, par.cx, par.cy);
  assert.ok(Math.hypot(c[0] - par.cx, c[1] - par.cy) < 1e-9);
  // K'⁻¹ · HI · K debe ser una rotación, con K' el punto principal recentrado.
  const f = r.focalPx, H = r.HI, filas = [0, 1, 2].map(i => [H[3 * i] * f, H[3 * i + 1] * f, H[3 * i] * par.cx + H[3 * i + 1] * par.cy + H[3 * i + 2]]);
  const Q = [filas[0].map((v, j) => (v - r.cx * filas[2][j]) / f), filas[1].map((v, j) => (v - r.cy * filas[2][j]) / f), filas[2]];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) assert.ok(Math.abs(Q[i][0] * Q[j][0] + Q[i][1] * Q[j][1] + Q[i][2] * Q[j][2] - (i === j ? 1 : 0)) < 1e-9);
  }
});

test('misma semilla, mismo resultado; no modifica los pares', () => {
  const par = puntosProyectados({ ...VARIANTES_PRUEBA.mano, ruido: 0.3, falsos: 0.2 });
  const copia = par.pares.slice();
  const a = estimarRectificacion(par.pares, { ...par, semilla: 7 });
  assert.deepEqual(estimarRectificacion(par.pares, { ...par, semilla: 7 }), a);
  assert.deepEqual(par.pares, copia);
});

test('pocas coincidencias, fotos sin relación y opciones inválidas', () => {
  const camara = { ancho: 640, alto: 480, focalPx: 640 };
  for (const cantidad of [0, 3, 29]) {
    const { pares } = puntosProyectados({ cantidad });
    assert.throws(() => estimarRectificacion(pares, camara), codigo('POCAS_COINCIDENCIAS'));
  }
  const azar = crearAzar(3), ruido = Float64Array.from({ length: 4 * 100 }, (_, i) => azar() * (i % 2 ? 479 : 639));
  assert.throws(() => estimarRectificacion(ruido, camara), codigo('POCAS_COINCIDENCIAS'));
  const { pares } = puntosProyectados({ cantidad: 100 });
  assert.throws(() => estimarRectificacion(pares, { ancho: 640, alto: 480 }), codigo('OPCION_INVALIDA'));
  assert.throws(() => estimarRectificacion(pares, { ...camara, umbral: 0 }), codigo('OPCION_INVALIDA'));
  assert.throws(() => estimarRectificacion(Float64Array.of(1, 2, NaN, 4), camara), codigo('OPCION_INVALIDA'));
});

test('invertirHomografia y escalarHomografia', () => {
  const H = Float64Array.of(1.02, 0.03, -12, -0.04, 0.98, 7, 1e-5, -4e-5, 1.01), s = 3.2;
  const I = invertirHomografia(H), E = escalarHomografia(H, s), aEscala = v => (v + 0.5) * s - 0.5;
  for (const [x, y] of [[0, 0], [639, 0], [100, 300], [639, 479]]) {
    const [u, v] = aplicar(H, x, y), vuelta = aplicar(I, u, v), e = aplicar(E, aEscala(x), aEscala(y));
    assert.ok(Math.hypot(vuelta[0] - x, vuelta[1] - y) < 1e-8);
    assert.ok(Math.hypot(e[0] - aEscala(u), e[1] - aEscala(v)) < 1e-8);
  }
  assert.throws(() => invertirHomografia(new Float64Array(9)), codigo('OPCION_INVALIDA'));
  assert.throws(() => escalarHomografia(H, 0), codigo('OPCION_INVALIDA'));
});

test('rectificar: identidad, traslación de medio píxel y fuera de la foto', () => {
  const gris = texturaSuave(40, 30);
  const rgba = { ancho: 40, alto: 30, datos: new Uint8ClampedArray(4800).map((_, i) => gris.datos[i >> 2] + (i & 3)) };
  const { HI } = rectificacionIdentidad({ ancho: 40, alto: 30, focalPx: 40 });
  for (const imagen of [gris, rgba]) {
    const r = rectificar(imagen, HI, 40, 30);
    assert.deepEqual(r.imagen, imagen);
    assert.ok(r.valida.datos.every(v => v === 1));
    // Corrida 10,5 a la derecha: promedio de dos vecinos, y las primeras 11 columnas quedan sin dato.
    const m = rectificar(imagen, Float64Array.of(1, 0, 10.5, 0, 1, 0, 0, 0, 1), 40, 30), c = imagen.datos.length / 1200;
    for (let y = 0; y < 30; y++) {
      for (let x = 0; x < 40; x++) {
        const i = y * 40 + x;
        assert.equal(m.valida.datos[i], x >= 11 ? 1 : 0);
        for (let k = 0; k < c; k++) {
          const p = (i - 11) * c + k;
          assert.equal(m.imagen.datos[i * c + k], x >= 11 ? Math.floor((imagen.datos[p] + imagen.datos[p + c] + 1) / 2) : 0);
        }
      }
    }
  }
  assert.throws(() => rectificar({ ancho: 40, alto: 30, datos: new Uint8Array(5) }, HI, 40, 30), codigo('IMAGEN_INVALIDA'));
});

test('rangoDisparidad cubre la disparidad real, incluso negativa', () => {
  for (const variante of Object.values(VARIANTES_PRUEBA)) {
    const par = puntosProyectados({ ...variante, ruido: 0.3, falsos: 0.2 });
    const r = estimarRectificacion(par.pares, par);
    const { dispMin, numDisp } = rangoDisparidad(r.inliers, r);
    const d = ordenar(medir(par.limpios, r).disparidad);
    assert.ok(Number.isInteger(dispMin) && numDisp % 16 === 0);
    assert.ok(dispMin <= d[0] && dispMin + numDisp - 1 >= d[d.length - 1], `${dispMin} + ${numDisp}: ${d[0]} a ${d[d.length - 1]}`);
    assert.ok(numDisp <= 96, `rango excesivo: ${numDisp}`);
  }
  const identidad = rectificacionIdentidad({ ancho: 100, alto: 100, focalPx: 100 });
  // d de -20 a -10: margen mínimo de 4 px; -24 a -6 son 19 valores.
  const pares = Float64Array.from({ length: 44 }, (_, i) => (i % 4 === 2 ? 50 + 20 - (i >> 2) : 50));
  assert.deepEqual(rangoDisparidad(pares, identidad), { dispMin: -24, numDisp: 32 });
  assert.throws(() => rangoDisparidad(identidad.inliers, identidad), codigo('POCAS_COINCIDENCIAS'));
});

test('estimarRectificacion con 800 pares en menos de 80 ms', t => {
  const par = puntosProyectados({ ...VARIANTES_PRUEBA.fuerte, ruido: 0.3, falsos: 0.2 }), tiempos = [];
  for (let i = 0; i < 6; i++) {
    const t0 = performance.now();
    estimarRectificacion(par.pares, par);
    if (i > 0) tiempos.push(performance.now() - t0);
  }
  const mediana = ordenar(tiempos)[2];
  t.diagnostic(`mediana: ${mediana.toFixed(1)} ms`);
  exigirTiempo(t, mediana, 80);
});

test('semilla negativa o no entera: OPCION_INVALIDA con detalle.clave', () => {
  const identidad = { ancho: 640, alto: 480, focalPx: 640 };
  for (const semilla of [-1, 1.5]) {
    assert.throws(() => estimarRectificacion(new Float64Array(0), { ...identidad, semilla }),
      e => e.codigo === 'OPCION_INVALIDA' && e.detalle.clave === 'semilla');
  }
});

test('argumentos ausentes: ErrorProfundidad, no TypeError', () => {
  const H = Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
  const gris = { ancho: 40, alto: 30, datos: new Uint8Array(1200) };
  const casos = [
    () => estimarRectificacion(new Float64Array(0)),
    () => estimarRectificacion(),
    () => rectificacionIdentidad(),
    () => rectificar(gris, null, 40, 30),
    () => rectificar(gris),
    () => invertirHomografia(),
    () => escalarHomografia(null, 2),
    () => rangoDisparidad(new Float64Array(4)),
  ];
  for (const caso of casos) assert.throws(caso, e => e.name === 'ErrorProfundidad' && typeof e.detalle.clave === 'string', String(caso));
  assert.throws(() => rangoDisparidad(new Float64Array(0), { HI: H, HD: H }),
    e => e.codigo === 'POCAS_COINCIDENCIAS' && e.detalle.cantidad === 0 && e.detalle.minimo === 1);
});
