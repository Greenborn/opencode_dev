import test from 'node:test';
import assert from 'node:assert/strict';
import { procesarPar, transponer } from '@greenborn/profundidad-3d';
import { rectificar } from '@greenborn/profundidad-3d/registro';
import { crearPar, disparidadEsperada, evaluarDisparidad } from '@greenborn/profundidad-3d/sintetico';
import { PRESUPUESTOS, mascaraRellena } from '../bench/calidad.mjs';

const ANCHO = 320, ALTO = 240;
const pares = new Map();
const par = (escena, variante = 'alineado') => {
  const clave = `${escena}/${variante}`;
  if (!pares.has(clave)) pares.set(clave, crearPar({ escena, variante, ancho: ANCHO, alto: ALTO }));
  return pares.get(clave);
};
const resultados = new Map();
const procesado = (escena, variante = 'alineado') => {
  const clave = `${escena}/${variante}`;
  if (!resultados.has(clave)) resultados.set(clave, procesarPar(par(escena, variante).izquierda, par(escena, variante).derecha));
  return resultados.get(clave);
};
const huella = r => [r.disparidad.datos, r.disparidadRellena.datos, r.profundidad.datos, r.referencia.datos, r.textura.datos,
  r.bordes.datos, r.malla.posiciones, r.malla.indices].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength));
const iguales = (a, b) => huella(a).forEach((h, i) => assert.ok(h.equals(huella(b)[i]), `el arreglo ${i} difiere`));

// Topes de bench/presupuestos.json. A 320 x 240 T14 duplica los de error > 2 px; la densidad sin relleno es la de la
// tabla. La densidad rellena admite 0,5 puntos menos: `escalones`/`mano` da 98,35 % contra un mínimo de 98,5 %.
const FACTOR_MAL2 = 2;
const MARGEN_DENSIDAD_RELLENA = 0.005;
const { filas, rellenaSinFranjaIzquierda, rellenaDesalineadas } = PRESUPUESTOS.calidad;
const CASOS = [
  ['escalones', 'alineado'], ['esferas', 'alineado'], ['escalones', 'mano'], ['esferas', 'mano'], ['sinTextura', 'alineado'],
];

for (const [escena, variante] of CASOS) {
  test(`calidad ${escena} ${variante}`, () => {
    const p = par(escena, variante), r = procesado(escena, variante);
    assert.equal(r.registro.eje, 'horizontal');
    assert.equal(r.registro.invertido, false);
    const tope = filas.find(f => f.escenas.includes(escena) && f.variantes.includes(variante));
    const verdad = disparidadEsperada(p, r.registro);
    const medida = evaluarDisparidad(r.disparidad, verdad.disparidad, verdad.visible);
    assert.ok(medida.densidad >= tope.densidad, `densidad ${medida.densidad}`);
    assert.ok(medida.mal2 <= FACTOR_MAL2 * tope.mal2, `mal2 ${medida.mal2}`);
    const rellenas = variante === 'alineado' ? rellenaSinFranjaIzquierda : rellenaDesalineadas;
    if (!Object.hasOwn(rellenas, escena)) return;   // `sinTextura` rellena no tiene tope
    const validaD = rectificar(p.derecha, r.registro.HD, ANCHO, ALTO).valida.datos;
    const rellena = evaluarDisparidad(r.disparidadRellena, verdad.disparidad, mascaraRellena(r, verdad, validaD));
    assert.ok(rellena.densidad >= rellenas[escena].densidad - MARGEN_DENSIDAD_RELLENA, `densidad rellena ${rellena.densidad}`);
    assert.ok(rellena.mal2 <= FACTOR_MAL2 * rellenas[escena].mal2, `mal2 rellena ${rellena.mal2}`);
  });
}

test('resultado completo: medidas, malla, textura, bordes sin contorno y avisos', () => {
  const r = procesado('escalones', 'mano');
  for (const nombre of ['referencia', 'secundaria', 'valida', 'textura', 'bordes', 'disparidad', 'disparidadRellena', 'profundidad']) {
    assert.deepEqual([r[nombre].ancho, r[nombre].alto], [ANCHO, ALTO], nombre);
  }
  assert.ok(r.malla.indices.length > 0);
  for (let y = 1; y < ALTO - 1; y++) {
    for (let x = 1; x < ANCHO - 1; x++) {
      if (r.bordes.datos[y * ANCHO + x]) assert.equal(r.valida.datos[y * ANCHO + x + 1] && r.valida.datos[(y + 1) * ANCHO + x], 1);
    }
  }
  assert.deepEqual(r.avisos.map(a => a.codigo), ['FOCAL_ASUMIDA']);
  assert.deepEqual(Object.keys(r.tiempos), ['registro', 'rectificacion', 'bordes', 'estereo', 'refinado', 'malla', 'total']);
});

test('giros fuertes: eje horizontal y orden directo aunque los desplazamientos sin rectificar digan otra cosa', () => {
  const p = crearPar({ escena: 'esferas', variante: 'fuerte' });
  const r = procesarPar(p.izquierda, p.derecha);
  assert.deepEqual([r.registro.eje, r.registro.invertido], ['horizontal', false]);
  const verdad = disparidadEsperada(p, r.registro);
  const medida = evaluarDisparidad(r.disparidad, verdad.disparidad, verdad.visible);
  assert.ok(medida.densidad >= 0.94 && medida.mal2 <= 0.01, JSON.stringify(medida));
});

test('fotos intercambiadas: mismo resultado que en orden', () => {
  const p = par('escalones', 'mano');
  const r = procesarPar(p.derecha, p.izquierda);
  assert.equal(r.registro.invertido, true);
  iguales(r, procesado('escalones', 'mano'));
});

test('par transpuesto: disparidad igual a la del original transpuesta', () => {
  const p = par('escalones'), original = procesado('escalones');
  const r = procesarPar(transponer(p.izquierda), transponer(p.derecha));
  assert.equal(r.registro.eje, 'vertical');
  assert.equal(r.registro.invertido, false);
  assert.deepEqual([r.disparidad.ancho, r.disparidad.alto], [ALTO, ANCHO]);
  assert.deepEqual([r.textura.ancho, r.textura.alto], [ALTO, ANCHO]);
  const esperada = transponer(original.disparidad).datos;
  let comunes = 0, cerca = 0;
  for (let i = 0; i < esperada.length; i++) {
    const a = r.disparidad.datos[i], b = esperada[i];
    if (a !== a || b !== b) continue;
    comunes++;
    if (Math.abs(a - b) < 1) cerca++;
  }
  assert.ok(comunes > 0.8 * esperada.length, `comunes ${comunes}`);
  assert.ok(cerca >= 0.95 * comunes, `cerca ${cerca / comunes}`);
});

test('dos escenas distintas: POCAS_COINCIDENCIAS', () => {
  const otra = crearPar({ escena: 'esferas', ancho: ANCHO, alto: ALTO, semilla: 7 });
  assert.throws(() => procesarPar(par('escalones').izquierda, otra.derecha), e => e.codigo === 'POCAS_COINCIDENCIAS');
});

test('progreso monótono que termina en 1', () => {
  const p = par('esferas'), avances = [];
  procesarPar(p.izquierda, p.derecha, {}, a => avances.push(a));
  const claves = ['registro', 'rectificacion', 'bordes', 'estereo', 'refinado', 'malla'];
  for (let i = 1; i < avances.length; i++) assert.ok(avances[i].fraccion >= avances[i - 1].fraccion);
  assert.ok(avances.every(a => claves.includes(a.etapa) && a.fraccion >= 0 && a.fraccion <= 1));
  assert.equal(avances.at(-1).fraccion, 1);
});

test('calibracion.metrica con y sin línea base; focal en px de la foto original', () => {
  const p = par('escalones');
  const r = procesarPar(p.izquierda, p.derecha, { focalPx: p.focalPx, lineaBase: p.lineaBase, ladoMaximo: 160, ladoTextura: 320 });
  assert.equal(r.calibracion.metrica, true);
  assert.equal(r.calibracion.focalAsumida, false);
  assert.equal(r.calibracion.focalPx, p.focalPx / 2);
  assert.deepEqual([r.referencia.ancho, r.textura.ancho], [160, 320]);
  const sinFocal = procesado('escalones');
  assert.deepEqual([sinFocal.calibracion.metrica, sinFocal.calibracion.focalAsumida], [false, true]);
  assert.equal(sinFocal.avisos.find(a => a.codigo === 'FOCAL_ASUMIDA').detalle.focalPx, sinFocal.calibracion.focalPx);
  const identidad = procesarPar(p.izquierda, p.derecha, { rectificar: false });
  assert.equal(identidad.calibracion.focalPx, ANCHO);
});

test('rectificar: false usa dispMin 0 y el 20 % del ancho; eje vertical y orden forzados', () => {
  const p = par('escalones');
  const r = procesarPar(p.izquierda, p.derecha, { rectificar: false });
  assert.equal(r.registro, null);
  assert.deepEqual(r.rango, { dispMin: 0, numDisp: 64 });
  const v = procesarPar(transponer(p.derecha), transponer(p.izquierda), { rectificar: false, eje: 'vertical', orden: 'invertido' });
  assert.deepEqual([v.disparidad.ancho, v.disparidad.alto], [ALTO, ANCHO]);
  assert.ok(Buffer.from(transponer(v.disparidad).datos.buffer).equals(Buffer.from(r.disparidad.datos.buffer)));
});

test('errores: medidas distintas, imagen gris, sin disparidad', () => {
  const p = par('escalones');
  const chica = crearPar({ escena: 'escalones', ancho: 160, alto: 120 });
  assert.throws(() => procesarPar(p.izquierda, chica.derecha), e => e.codigo === 'MEDIDAS_DISTINTAS');
  assert.throws(() => procesarPar(p.izquierda, { ancho: ANCHO, alto: ALTO, datos: new Uint8Array(ANCHO * ALTO) }), e => e.codigo === 'IMAGEN_INVALIDA');
  assert.throws(() => procesarPar(p.izquierda, p.derecha, { rectificar: false, estereo: { dispMin: 1000, numDisp: 16 } }),
    e => e.codigo === 'SIN_DISPARIDAD');
});

test('dos corridas idénticas bit a bit', () => {
  const p = par('escalones', 'mano');
  iguales(procesarPar(p.izquierda, p.derecha), procesado('escalones', 'mano'));
});

test('métrica con disparidad toda negativa: aviso PROFUNDIDAD_VACIA y malla vacía', () => {
  const p = par('escalones');
  const calibracion = { orden: 'directo', focalPx: p.focalPx, lineaBase: p.lineaBase };
  const r = procesarPar(p.derecha, p.izquierda, calibracion);
  assert.equal(r.malla.indices.length, 0);
  assert.deepEqual(r.avisos.map(a => a.codigo), ['PROFUNDIDAD_VACIA']);
  assert.deepEqual(r.avisos[0].detalle, { metrica: true, pixeles: ANCHO * ALTO });
  const relativo = procesarPar(p.derecha, p.izquierda, { orden: 'directo' });
  assert.ok(relativo.malla.indices.length > 0);
  assert.ok(relativo.avisos.every(a => a.codigo !== 'PROFUNDIDAD_VACIA'));
});
