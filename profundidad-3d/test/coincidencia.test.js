import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularDisparidad, bytesDeVolumen } from '../src/estereo/coincidencia.js';
import { parDesplazado, texturaSuave } from './ayudas/pares.js';
import { exigirTiempo } from './ayudas/tiempos.js';

// Fracción de píxeles evaluados que tienen disparidad y error menor que `tope`. Se excluye el contorno de 5 px.
function aciertos(estimada, verdad, mascara, tope) {
  const { ancho, alto } = estimada;
  let total = 0, buenos = 0;
  for (let y = 5; y < alto - 5; y++) {
    for (let x = 5; x < ancho - 5; x++) {
      const i = y * ancho + x;
      if (!mascara.datos[i]) continue;
      total++;
      if (Math.abs(estimada.datos[i] - verdad.datos[i]) < tope) buenos++;
    }
  }
  assert.ok(total > 0);
  return buenos / total;
}

const ANCHO = 240, ALTO = 180;
const constante = d => parDesplazado({ ancho: ANCHO, alto: ALTO, disparidadDe: () => d });
const porciento = v => `${(100 * v).toFixed(2)} %`;

test('disparidad 12 constante: 99 % con error menor que 0,5 px', t => {
  const p = constante(12);
  const d = calcularDisparidad(p.izquierda, p.derecha, { dispMin: 0, numDisp: 32 });
  const a = aciertos(d, p.disparidad, p.visible, 0.5);
  t.diagnostic(`aciertos ${porciento(a)}`);
  assert.ok(a >= 0.99, porciento(a));
});

test('tres zonas: 95 % con error menor que 1 px fuera de las oclusiones', t => {
  const p = parDesplazado({ ancho: ANCHO, alto: ALTO, disparidadDe: x => (x < 80 ? 6 : x < 160 ? 18 : 11) });
  const d = calcularDisparidad(p.izquierda, p.derecha, { dispMin: 0, numDisp: 32 });
  const a = aciertos(d, p.disparidad, p.visible, 1);
  t.diagnostic(`aciertos ${porciento(a)}`);
  assert.ok(a >= 0.95, porciento(a));
});

test('dispMin negativo', t => {
  const p = constante(-9);
  const d = calcularDisparidad(p.izquierda, p.derecha, { dispMin: -16, numDisp: 32 });
  const a = aciertos(d, p.disparidad, p.visible, 0.5);
  t.diagnostic(`aciertos ${porciento(a)}`);
  assert.ok(a >= 0.99, porciento(a));
});

test('exposición por 1,2 no empeora más de 1 punto', t => {
  const p = parDesplazado({ ancho: ANCHO, alto: ALTO, disparidadDe: x => (x < 120 ? 8 : 16) });
  const clara = { ...p.derecha, datos: p.derecha.datos.map(v => Math.min(255, Math.round(v * 1.2))) };
  const base = aciertos(calcularDisparidad(p.izquierda, p.derecha, { dispMin: 0, numDisp: 32 }), p.disparidad, p.visible, 1);
  const con = aciertos(calcularDisparidad(p.izquierda, clara, { dispMin: 0, numDisp: 32 }), p.disparidad, p.visible, 1);
  t.diagnostic(`base ${porciento(base)}, con exposición ${porciento(con)}`);
  assert.ok(con >= base - 0.01);
});

test('la franja sin solape queda en NaN', t => {
  const p = constante(20);
  const d = calcularDisparidad(p.izquierda, p.derecha, { dispMin: 0, numDisp: 32 });
  // La columna 19 puede emparejarse con d = 19: el error de 1 px pasa la consistencia (tolerancia 1).
  let lejos = 0, ultima = 0;
  for (let y = 0; y < ALTO; y++) {
    for (let x = 0; x < 20; x++) {
      if (Number.isNaN(d.datos[y * ANCHO + x])) continue;
      if (x < 19) lejos++;
      else ultima++;
    }
  }
  t.diagnostic(`válidos en la franja: ${lejos} en x < 19 y ${ultima} en x = 19, de ${20 * ALTO}`);
  assert.equal(lejos, 0);
  assert.ok(lejos + ultima <= 0.02 * 20 * ALTO);
});

test('respeta las máscaras y no modifica las entradas', () => {
  const p = constante(12);
  const validaI = { ancho: ANCHO, alto: ALTO, datos: new Uint8Array(ANCHO * ALTO).fill(1) };
  const validaD = { ancho: ANCHO, alto: ALTO, datos: new Uint8Array(ANCHO * ALTO).fill(1) };
  for (let y = 40; y < 80; y++) validaI.datos.fill(0, y * ANCHO + 50, y * ANCHO + 90);
  for (let y = 100; y < 140; y++) validaD.datos.fill(0, y * ANCHO + 120, y * ANCHO + 160);
  const antes = [p.izquierda, p.derecha, validaI, validaD].map(x => x.datos.slice());
  const d = calcularDisparidad(p.izquierda, p.derecha, { dispMin: 0, numDisp: 32, validaI, validaD });
  for (let y = 0; y < ALTO; y++) {
    for (let x = 0; x < ANCHO; x++) {
      const i = y * ANCHO + x, v = d.datos[i];
      if (!validaI.datos[i]) assert.ok(Number.isNaN(v), `validaI (${x}, ${y})`);
      else if (!Number.isNaN(v)) {
        // Con subpíxel, el emparejado entero está a menos de 1 px de x - v.
        const a = Math.floor(x - v), b = Math.ceil(x - v);
        assert.ok(validaD.datos[y * ANCHO + a] || validaD.datos[y * ANCHO + b], `validaD (${x}, ${y})`);
      }
    }
  }
  [p.izquierda, p.derecha, validaI, validaD].forEach((x, k) => assert.deepEqual(x.datos, antes[k]));
});

test('subpíxel: desplazamiento de 7,5 px', t => {
  const izquierda = texturaSuave(ANCHO, ALTO, 3);
  const datos = new Uint8Array(ANCHO * ALTO);
  for (let y = 0; y < ALTO; y++) {
    for (let x = 0; x < ANCHO; x++) {
      const f = y * ANCHO;
      datos[f + x] = Math.round((izquierda.datos[f + Math.min(ANCHO - 1, x + 7)] + izquierda.datos[f + Math.min(ANCHO - 1, x + 8)]) / 2);
    }
  }
  const d = calcularDisparidad(izquierda, { ancho: ANCHO, alto: ALTO, datos }, { dispMin: 0, numDisp: 16 });
  let suma = 0, n = 0;
  for (let y = 5; y < ALTO - 5; y++) {
    for (let x = 16; x < ANCHO - 16; x++) {
      const v = d.datos[y * ANCHO + x];
      if (!Number.isNaN(v)) { suma += v; n++; }
    }
  }
  t.diagnostic(`media ${(suma / n).toFixed(3)} sobre ${n} píxeles`);
  assert.ok(suma / n >= 7.3 && suma / n <= 7.7);
});

test('4 direcciones, progreso y resultado repetible', () => {
  const p = constante(12);
  const fracciones = [];
  const a = calcularDisparidad(p.izquierda, p.derecha, { dispMin: 0, numDisp: 32, direcciones: 4 }, e => fracciones.push(e.fraccion));
  assert.deepEqual(fracciones, [0.25, 0.5, 0.75, 1]);
  assert.ok(aciertos(a, p.disparidad, p.visible, 0.5) >= 0.99);
  const b = calcularDisparidad(p.izquierda, p.derecha, { dispMin: 0, numDisp: 32, direcciones: 4 });
  assert.deepEqual(new Uint32Array(a.datos.buffer), new Uint32Array(b.datos.buffer));
});

test('volumen excesivo: MEMORIA_INSUFICIENTE sin reservar', () => {
  assert.equal(bytesDeVolumen(640, 480, 80), 73728000);
  const gris = { ancho: 2000, alto: 1500, datos: new Uint8Array(3e6) };
  const antes = process.memoryUsage().arrayBuffers;
  assert.throws(() => calcularDisparidad(gris, gris, { dispMin: 0, numDisp: 256 }),
    e => e.codigo === 'MEMORIA_INSUFICIENTE' && e.detalle.ladoMaximo > 0 && e.detalle.ladoMaximo < 2000);
  assert.ok(process.memoryUsage().arrayBuffers - antes < 1e6);
});

test('entradas inválidas', () => {
  const p = constante(4), opciones = { dispMin: 0, numDisp: 16 };
  const falla = (codigo, f) => assert.throws(f, e => e.codigo === codigo);
  falla('OPCION_INVALIDA', () => calcularDisparidad(p.izquierda, p.derecha, {}));
  falla('OPCION_INVALIDA', () => calcularDisparidad(p.izquierda, p.derecha, { ...opciones, direcciones: 5 }));
  falla('OPCION_INVALIDA', () => calcularDisparidad(p.izquierda, p.derecha, { ...opciones, P2: 9000 }));
  falla('IMAGEN_INVALIDA', () => calcularDisparidad({ ancho: 10, alto: 10, datos: new Uint8Array(5) }, p.derecha, opciones));
  falla('MEDIDAS_DISTINTAS', () => calcularDisparidad(p.izquierda, texturaSuave(10, 10), opciones));
});

test('640 x 480 x 80 con 8 direcciones en menos de 1,8 s', t => {
  const p = parDesplazado({ ancho: 640, alto: 480, disparidadDe: x => (x < 320 ? 20 : 45) });
  const tiempos = [];
  let d;
  for (let i = 0; i < 6; i++) {
    const t0 = performance.now();
    d = calcularDisparidad(p.izquierda, p.derecha, { dispMin: 0, numDisp: 80 });
    if (i > 0) tiempos.push(performance.now() - t0); // la primera es de calentamiento
  }
  tiempos.sort((a, b) => a - b);
  t.diagnostic(`ms: mediana ${tiempos[2].toFixed(0)}, todas ${tiempos.map(v => v.toFixed(0)).join(', ')}`);
  assert.ok(aciertos(d, p.disparidad, p.visible, 1) >= 0.95);
  exigirTiempo(t, tiempos[2], 1800);
});

test('el ladoMaximo sugerido alcanza con numDisp fijo y con numDisp proporcional al ancho', () => {
  for (const [ancho, alto, numDisp] of [[1280, 960, 400], [960, 1280, 400], [2000, 1500, 256], [1001, 667, 700]]) {
    const gris = { ancho, alto, datos: new Uint8Array(ancho * alto) };
    let sugerido = null;
    assert.throws(() => calcularDisparidad(gris, gris, { dispMin: 0, numDisp }), e => {
      sugerido = e.detalle.ladoMaximo;
      return e.codigo === 'MEMORIA_INSUFICIENTE';
    });
    const escala = sugerido / Math.max(ancho, alto);
    const w = Math.round(ancho * escala), h = Math.round(alto * escala);
    assert.ok(sugerido >= 32);
    assert.ok(bytesDeVolumen(w, h, numDisp) <= 400e6, `fijo ${ancho} x ${alto} x ${numDisp}: ${sugerido}`);
    assert.ok(bytesDeVolumen(w, h, Math.ceil(numDisp * escala / 16) * 16) <= 400e6, `automático: ${sugerido}`);
  }
});
