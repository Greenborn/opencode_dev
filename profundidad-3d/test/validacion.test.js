// Los módulos comparten el validador de nucleo/: datos con el tipo de 5.1 o IMAGEN_INVALIDA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validarImagen, procesarPar } from '@greenborn/profundidad-3d';
import { suavizar, gradiente, detectarBordes, umbralesAutomaticos } from '@greenborn/profundidad-3d/bordes';
import { detectarEsquinas, emparejar } from '@greenborn/profundidad-3d/registro';
import { calcularDisparidad, rellenarHuecos, medianaGuiada } from '@greenborn/profundidad-3d/estereo';
import { crearMalla, aProfundidad } from '@greenborn/profundidad-3d/malla';

const plano = (datos, ancho = 8, alto = 8) => ({ ancho, alto, datos });
const invalida = e => e.codigo === 'IMAGEN_INVALIDA';

test('gris: solo Uint8Array, salvo suavizar, que también recibe Mapa', () => {
  const gris = plano(new Uint8Array(64));
  const mapa = plano(new Float32Array(64));
  suavizar(gris, 1);
  suavizar(mapa, 1);
  for (const Tipo of [Uint8ClampedArray, Float32Array, Array]) {
    const mala = plano(new Tipo(64));
    for (const f of [
      () => detectarBordes(mala), () => detectarEsquinas(mala), () => emparejar(mala, gris),
      () => calcularDisparidad(mala, gris, { dispMin: 0, numDisp: 4 }), () => medianaGuiada(mapa, mala),
    ]) assert.throws(f, invalida, `${f} con ${Tipo.name}`);
  }
});

test('Mapa e ImagenRGBA: tipo exacto de 5.1', () => {
  const gris = plano(new Uint8Array(64));
  assert.throws(() => suavizar(plano(new Uint8ClampedArray(64)), 1), invalida);
  assert.throws(() => gradiente(gris), invalida);
  assert.throws(() => umbralesAutomaticos(gris), invalida);
  assert.throws(() => rellenarHuecos(gris), invalida);
  assert.throws(() => aProfundidad(gris, { focalPx: null, lineaBase: null }), invalida);
  const rgba = plano(new Uint8Array(256));
  assert.throws(() => validarImagen(rgba, 'x'), invalida);
  assert.throws(() => procesarPar(rgba, rgba), invalida);
  const datos = {
    profundidad: plano(new Float32Array(64)), disparidad: plano(new Float32Array(64)),
    imagen: plano(new Array(256).fill(0)), focalPx: 10, cx: 3.5, cy: 3.5,
  };
  assert.throws(() => crearMalla(datos), invalida);
});
