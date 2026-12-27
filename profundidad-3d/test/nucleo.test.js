import test from 'node:test';
import assert from 'node:assert/strict';
import { ErrorProfundidad, OPCIONES, combinarOpciones, crearMapa, crearMascara } from '@greenborn/profundidad-3d';

const invalida = clave => e => e instanceof ErrorProfundidad && e.codigo === 'OPCION_INVALIDA' && e.detalle.clave === clave;

test('ErrorProfundidad lleva código y detalle', () => {
  const e = new ErrorProfundidad('OCUPADO', 'ocupado', { a: 1 });
  assert.ok(e instanceof Error);
  assert.equal(e.codigo, 'OCUPADO');
  assert.deepEqual(e.detalle, { a: 1 });
  assert.equal(new ErrorProfundidad('OCUPADO', 'x').detalle, null);
});

test('crearMapa y crearMascara', () => {
  const m = crearMapa(3, 2);
  assert.equal(m.datos.length, 6);
  assert.ok(m.datos.every(Number.isNaN));
  assert.ok(crearMapa(3, 2, 7).datos.every(v => v === 7));
  assert.ok(crearMascara(3, 2).datos.every(v => v === 0));
  for (const [a, b] of [[0, 1], [1.5, 2], [undefined, 2]]) assert.throws(() => crearMapa(a, b), e => e.codigo === 'IMAGEN_INVALIDA');
});

test('OPCIONES está congelado en profundidad', () => {
  assert.ok(Object.isFrozen(OPCIONES) && Object.isFrozen(OPCIONES.estereo));
});

test('combinarOpciones completa sin tocar la entrada ni los valores por defecto', () => {
  assert.deepEqual(combinarOpciones(), OPCIONES);
  const entrada = { estereo: { P2: 300 }, focalPx: 500, eje: undefined };
  const o = combinarOpciones(entrada);
  assert.equal(o.estereo.P2, 300);
  assert.equal(o.estereo.P1, 16);
  assert.equal(o.focalPx, 500);
  assert.equal(o.eje, 'auto');
  o.malla.paso = 9;
  assert.equal(OPCIONES.malla.paso, 2);
  assert.deepEqual(entrada, { estereo: { P2: 300 }, focalPx: 500, eje: undefined });
  assert.deepEqual(combinarOpciones(o), o);
});

test('combinarOpciones rechaza claves desconocidas, tipos y rangos', () => {
  const casos = [
    [{ nada: 1 }, 'nada'],
    [{ estereo: { nada: 1 } }, 'estereo.nada'],
    [{ toString: 1 }, 'toString'],
    [{ estereo: null }, 'estereo'],
    [{ ladoMaximo: '640' }, 'ladoMaximo'],
    [{ ladoMaximo: null }, 'ladoMaximo'],
    [{ eje: 'diagonal' }, 'eje'],
    [{ rectificar: 1 }, 'rectificar'],
    [{ focalPx: -1 }, 'focalPx'],
    [{ bordes: { umbralBajo: 200 } }, 'bordes.umbralBajo'],
    [{ estereo: { numDisp: 64 } }, 'estereo.numDisp'],
    [{ estereo: { direcciones: 6 } }, 'estereo.direcciones'],
    [{ estereo: { P2: 10 } }, 'estereo.P2'],
    [{ estereo: { P2: 9000 } }, 'estereo.P2'],
    [{ profundidad: { relacion: 1 } }, 'profundidad.relacion'],
    [{ malla: { paso: 0.5 } }, 'malla.paso'],
  ];
  for (const [opciones, clave] of casos) assert.throws(() => combinarOpciones(opciones), invalida(clave), JSON.stringify(opciones));
  assert.throws(() => combinarOpciones(null), e => e.codigo === 'OPCION_INVALIDA');
  assert.equal(combinarOpciones({ estereo: { dispMin: -8, numDisp: 64 } }).estereo.dispMin, -8);
});
