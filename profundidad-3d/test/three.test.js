import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { crearObjeto3D, liberarObjeto3D, encuadre } from '@greenborn/profundidad-3d/three';

const caja = { min: [0, 0, -2], max: [1, 1, -1] };
const malla = () => ({
  posiciones: new Float32Array([0, 0, -1, 1, 0, -1, 0, 1, -2, 1, 1, -2]),
  normales: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
  uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
  colores: new Uint8Array(12).fill(128),
  indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  caja,
});
const nube = () => ({ posiciones: malla().posiciones, colores: malla().colores, caja });
const imagen = () => ({ ancho: 2, alto: 2, datos: new Uint8ClampedArray(16).fill(200) });

for (const modo of ['malla', 'alambre']) {
  test(`modo ${modo}: atributos, tipos y arreglos sin copiar`, () => {
    const m = malla();
    const o = crearObjeto3D(THREE, m, { modo });
    assert.ok(o.isMesh);
    const g = o.geometry;
    assert.equal(g.getAttribute('position').count, 4);
    assert.equal(g.getIndex().count, 6);
    assert.equal(g.getAttribute('position').array, m.posiciones);
    assert.equal(g.getAttribute('normal').array, m.normales);
    assert.equal(g.getAttribute('uv').array, m.uvs);
    assert.equal(g.getAttribute('color').array, m.colores);
    assert.equal(g.getAttribute('color').normalized, true);
    assert.equal(g.getIndex().array, m.indices);
    assert.ok(o.material.isMeshBasicMaterial);
    assert.equal(o.material.side, THREE.DoubleSide);
    assert.equal(o.material.wireframe, modo === 'alambre');
    assert.equal(o.material.vertexColors, true);
    assert.equal(o.material.map, null);
  });
}

test('modo puntos con nube y con malla', () => {
  for (const datos of [nube(), malla()]) {
    const o = crearObjeto3D(THREE, datos, { modo: 'puntos', tamanoPunto: 0.05, textura: imagen() });
    assert.ok(o.isPoints);
    assert.equal(o.geometry.getAttribute('position').count, 4);
    assert.equal(o.geometry.getIndex(), null);
    assert.equal(o.material.size, 0.05);
    assert.equal(o.material.vertexColors, true);
    assert.equal(o.material.map, null);
  }
});

test('textura desde ImagenRGBA y desde THREE.Texture', () => {
  const img = imagen();
  const o = crearObjeto3D(THREE, malla(), { textura: img });
  const t = o.material.map;
  assert.ok(t.isDataTexture);
  assert.equal(t.image.data.buffer, img.datos.buffer);
  assert.equal(t.flipY, false);
  assert.equal(t.colorSpace, THREE.SRGBColorSpace);
  assert.equal(o.material.vertexColors, false);
  assert.equal(o.geometry.getAttribute('color'), undefined);
  const propia = new THREE.Texture();
  assert.equal(crearObjeto3D(THREE, malla(), { textura: propia }).material.map, propia);
});

test('los colores por vértice se convierten de sRGB en el shader real de three', () => {
  for (const [modo, nombre] of [['malla', 'basic'], ['puntos', 'points']]) {
    const o = crearObjeto3D(THREE, malla(), { modo });
    const shader = { vertexShader: THREE.ShaderLib[nombre].vertexShader };
    o.material.onBeforeCompile(shader);
    assert.match(shader.vertexShader, /#include <color_vertex>\nvColor\.rgb = mix/);
  }
});

test('entradas inválidas', () => {
  const codigo = c => e => e.codigo === c;
  assert.throws(() => crearObjeto3D(THREE, malla(), { modo: 'otro' }), codigo('OPCION_INVALIDA'));
  assert.throws(() => crearObjeto3D(THREE, nube()), codigo('OPCION_INVALIDA'));
  assert.throws(() => crearObjeto3D(THREE, nube(), { modo: 'puntos', tamanoPunto: 0 }), codigo('OPCION_INVALIDA'));
  assert.throws(() => crearObjeto3D(THREE, malla(), { textura: { ancho: 2, alto: 2, datos: new Uint8Array(3) } }), codigo('IMAGEN_INVALIDA'));
});

test('liberarObjeto3D libera geometría, material y textura', () => {
  for (const opciones of [{ textura: imagen() }, {}, { modo: 'puntos' }]) {
    const o = crearObjeto3D(THREE, malla(), opciones);
    const recursos = [o.geometry, o.material, o.material.map].filter(r => r !== null);
    let liberados = 0;
    for (const r of recursos) r.addEventListener('dispose', () => { liberados++; });
    liberarObjeto3D(o);
    assert.equal(liberados, recursos.length);
  }
});

test('encuadre: centro de la caja y esfera dentro de 50°', () => {
  const { objetivo, distancia } = encuadre(caja);
  assert.deepEqual(objetivo, { x: 0.5, y: 0.5, z: -1.5 });
  assert.ok(Math.abs(distancia - Math.sqrt(3) / 2 / Math.sin(25 * Math.PI / 180)) < 1e-12);
  assert.equal(encuadre({ min: [0, 0, 0], max: [0, 0, 0] }).distancia, 1);
});

test('src/three no importa three', () => {
  const carpeta = new URL('../src/three/', import.meta.url);
  for (const f of readdirSync(carpeta)) assert.doesNotMatch(readFileSync(new URL(f, carpeta), 'utf8'), /from 'three/);
});

test('OPCION_INVALIDA lleva detalle { clave }', () => {
  const de = clave => e => {
    assert.equal(e.codigo, 'OPCION_INVALIDA');
    assert.deepEqual(e.detalle, { clave });
    return true;
  };
  assert.throws(() => crearObjeto3D(THREE, malla(), { modo: 'otro' }), de('modo'));
  assert.throws(() => crearObjeto3D(THREE, nube()), de('modo'));
  assert.throws(() => crearObjeto3D(THREE, nube(), { modo: 'puntos', tamanoPunto: 0 }), de('tamanoPunto'));
});
