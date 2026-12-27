import test from 'node:test';
import assert from 'node:assert/strict';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { importar } from './ayudas/contrato.js';
import { exigirTiempo } from './ayudas/tiempos.js';

const { exportarPLY, exportarOBJ, exportarGLB } = await importar('./exportar');

// Grilla de ancho x alto vértices, independiente de crearMalla.
function grilla(ancho, alto) {
  const n = ancho * alto;
  const m = {
    posiciones: new Float32Array(3 * n), normales: new Float32Array(3 * n), uvs: new Float32Array(2 * n),
    colores: new Uint8Array(3 * n), indices: new Uint32Array(6 * (ancho - 1) * (alto - 1)),
  };
  let k = 0;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x;
      m.posiciones.set([x * 0.1, (0 - y) * 0.1, -3 - ((x * y) % 7) * 0.01], 3 * i);
      m.normales.set([0, 0, 1], 3 * i);
      m.uvs.set([(x + 0.5) / ancho, (y + 0.5) / alto], 2 * i);
      m.colores.set([(x * 90) % 256, (y * 70) % 256, (i * 13) % 256], 3 * i);
      if (x < ancho - 1 && y < alto - 1) { m.indices.set([i, i + ancho, i + 1, i + 1, i + ancho, i + ancho + 1], k); k += 6; }
    }
  }
  return m;
}
// Largo impar a propósito, para probar el relleno.
const textura = { bytes: Uint8Array.from({ length: 1001 }, (_, i) => (i * 31) % 256), tipo: 'image/png', nombre: 'textura.png' };
const invalida = e => e.codigo === 'OPCION_INVALIDA';

function leerPLY(bytes) {
  const texto = Buffer.from(bytes).toString('latin1');
  const fin = texto.indexOf('end_header\n') + 11;
  const cabecera = texto.slice(0, fin);
  assert.match(cabecera, /^ply\nformat binary_little_endian 1\.0\n/);
  const n = +cabecera.match(/element vertex (\d+)/)[1];
  const caras = +(cabecera.match(/element face (\d+)/)?.[1] ?? 0);
  const conNormales = cabecera.includes('property float nx');
  const v = new DataView(bytes.buffer, bytes.byteOffset);
  const r = { posiciones: [], normales: [], colores: [], indices: [] };
  let o = fin;
  const flotantes = destino => { for (let k = 0; k < 3; k++, o += 4) destino.push(v.getFloat32(o, true)); };
  for (let i = 0; i < n; i++) {
    flotantes(r.posiciones);
    if (conNormales) flotantes(r.normales);
    r.colores.push(bytes[o++], bytes[o++], bytes[o++]);
  }
  for (let i = 0; i < caras; i++) {
    assert.equal(bytes[o++], 3);
    for (let k = 0; k < 3; k++, o += 4) r.indices.push(v.getUint32(o, true));
  }
  assert.equal(o, bytes.length);
  return r;
}

test('PLY de malla y de nube', () => {
  const m = grilla(5, 4);
  const r = leerPLY(exportarPLY(m));
  assert.deepEqual(r.posiciones, [...m.posiciones]);
  assert.deepEqual(r.normales, [...m.normales]);
  assert.deepEqual(r.colores, [...m.colores]);
  assert.deepEqual(r.indices, [...m.indices]);
  const nube = leerPLY(exportarPLY({ posiciones: m.posiciones, colores: m.colores, caja: null }));
  assert.deepEqual(nube.posiciones, [...m.posiciones]);
  assert.deepEqual(nube.colores, [...m.colores]);
  assert.equal(nube.indices.length, 0);
});

test('OBJ: posiciones, colores, uvs invertidas, normales, caras y MTL', () => {
  const m = grilla(90, 60);   // más de un bloque de 4096 líneas
  const { obj, mtl } = exportarOBJ(m, { nombre: 'mi_modelo-1', textura });
  const r = { v: [], vt: [], vn: [], f: [] };
  for (const linea of obj.split('\n')) {
    const [tipo, ...resto] = linea.split(' ');
    if (tipo === 'f') r.f.push(...resto.map(t => { const [a, b, c] = t.split('/').map(Number); assert.ok(a === b && b === c); return a - 1; }));
    else if (Object.hasOwn(r, tipo)) r[tipo].push(resto.map(Number));
  }
  assert.deepEqual(r.v.flatMap(f => f.slice(0, 3).map(Math.fround)), [...m.posiciones]);
  assert.deepEqual(r.v.flatMap(f => f.slice(3).map(c => Math.round(c * 255))), [...m.colores]);
  r.vt.forEach(([u, v], i) => assert.ok(Math.abs(u - m.uvs[2 * i]) < 1e-6 && Math.abs(1 - v - m.uvs[2 * i + 1]) < 1e-6));
  assert.equal(r.vt.length, 5400);
  assert.deepEqual(r.vn.flat(), [...m.normales]);
  assert.deepEqual(r.f, [...m.indices]);
  assert.match(obj, /^mtllib mi_modelo-1\.mtl\n/);
  assert.match(mtl, /newmtl mi_modelo-1\n[\s\S]*map_Kd textura\.png\n/);
  const sin = exportarOBJ(m);
  assert.equal(sin.mtl, null);
  assert.doesNotMatch(sin.obj, /mtllib|usemtl/);
});

function leerGLB(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset);
  assert.equal(v.getUint32(0, true), 0x46546c67);
  assert.equal(v.getUint32(4, true), 2);
  assert.equal(v.getUint32(8, true), bytes.length);
  const largoJson = v.getUint32(12, true);
  assert.equal(largoJson % 4, 0);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + largoJson)));
  const inicio = 20 + largoJson;
  const largoBin = v.getUint32(inicio, true);
  assert.equal(v.getUint32(inicio + 4, true), 0x004e4942);
  assert.equal(largoBin % 4, 0);
  assert.equal(inicio + 8 + largoBin, bytes.length);
  assert.equal(json.buffers[0].byteLength, largoBin);
  for (const bv of json.bufferViews) {
    assert.equal(bv.byteOffset % 4, 0);
    assert.ok(bv.byteOffset + bv.byteLength <= largoBin);
  }
  const bloque = i => { const bv = json.bufferViews[i]; return bytes.slice(inicio + 8 + bv.byteOffset, inicio + 8 + bv.byteOffset + bv.byteLength); };
  const leer = (i, Tipo) => [...new Tipo(bloque(json.accessors[i].bufferView).buffer)];
  return { json, bloque, leer, primitiva: json.meshes[0].primitives[0] };
}

test('GLB sin textura: COLOR_0 lineal, min y max, material', () => {
  const m = grilla(5, 4);
  const { json, leer, primitiva } = leerGLB(exportarGLB(m));
  const a = primitiva.attributes;
  assert.deepEqual(leer(a.POSITION, Float32Array), [...m.posiciones]);
  assert.deepEqual(leer(a.NORMAL, Float32Array), [...m.normales]);
  assert.deepEqual(leer(primitiva.indices, Uint32Array), [...m.indices]);
  const lineal = s => { s /= 255; return Math.round(255 * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)); };
  const rgba = leer(a.COLOR_0, Uint8Array);
  assert.deepEqual(rgba.filter((_, i) => i % 4 !== 3), [...m.colores].map(lineal));
  assert.ok(rgba.every((c, i) => i % 4 !== 3 || c === 255));
  assert.equal(json.accessors[a.COLOR_0].normalized, true);
  const pos = json.accessors[a.POSITION];
  for (let k = 0; k < 3; k++) {
    const eje = [...m.posiciones].filter((_, i) => i % 3 === k);
    assert.equal(pos.min[k], Math.min(...eje));
    assert.equal(pos.max[k], Math.max(...eje));
  }
  assert.equal(json.materials[0].doubleSided, true);
  assert.equal(json.materials[0].pbrMetallicRoughness.metallicFactor, 0);
  assert.deepEqual(json.extensionsUsed, ['KHR_materials_unlit']);
  assert.equal(json.images, undefined);
});

test('GLB con textura: bytes intactos y uvs sin invertir', () => {
  const m = grilla(5, 4);
  const { json, bloque, leer, primitiva } = leerGLB(exportarGLB(m, { textura }));
  assert.deepEqual(leer(primitiva.attributes.TEXCOORD_0, Float32Array), [...m.uvs]);
  assert.equal(primitiva.attributes.COLOR_0, undefined);
  assert.equal(json.images[0].mimeType, 'image/png');
  assert.deepEqual(bloque(json.images[0].bufferView), textura.bytes);
});

test('GLB leído con GLTFLoader de three', async () => {
  const m = grilla(5, 4);
  const bytes = exportarGLB(m);
  const gltf = await new Promise((resolver, rechazar) => new GLTFLoader().parse(bytes.buffer, '', resolver, rechazar));
  const malla = gltf.scene.children[0];
  assert.deepEqual([...malla.geometry.attributes.position.array], [...m.posiciones]);
  assert.deepEqual([...malla.geometry.index.array], [...m.indices]);
  assert.equal(malla.geometry.attributes.color.count, 20);
  assert.equal(malla.material.type, 'MeshBasicMaterial');
});

test('entradas inválidas', () => {
  const vacia = { posiciones: new Float32Array(0), normales: new Float32Array(0), uvs: new Float32Array(0), colores: new Uint8Array(0), indices: new Uint32Array(0) };
  for (const exportar of [exportarPLY, exportarOBJ, exportarGLB]) assert.throws(() => exportar(vacia), invalida);
  const m = grilla(3, 3);
  for (const nombre of ['', '..', 'a b', '../x', 'a\nmap_Kd y', 'año']) assert.throws(() => exportarOBJ(m, { nombre }), invalida);
  assert.throws(() => exportarOBJ(m, { textura: { ...textura, nombre: 'a/b.png' } }), invalida);
  assert.throws(() => exportarGLB(m, { textura: { ...textura, tipo: 'image/gif' } }), invalida);
  assert.throws(() => exportarGLB({ ...m, colores: new Uint8Array(3) }), invalida);
});

test('OPCION_INVALIDA lleva detalle.clave', () => {
  const m = grilla(3, 3);
  const clave = esperada => e => invalida(e) && Object.keys(e.detalle).join() === 'clave' && e.detalle.clave === esperada;
  assert.throws(() => exportarPLY(), clave('posiciones'));
  assert.throws(() => exportarPLY({ ...m, posiciones: new Float32Array(4) }), clave('posiciones'));
  assert.throws(() => exportarPLY({ ...m, colores: null }), clave('colores'));
  assert.throws(() => exportarGLB({ ...m, indices: new Uint32Array(0) }), clave('indices'));
  assert.throws(() => exportarGLB({ ...m, normales: null }), clave('normales'));
  assert.throws(() => exportarOBJ({ ...m, uvs: null }), clave('uvs'));
  assert.throws(() => exportarOBJ(m, { nombre: 'a b' }), clave('nombre'));
  assert.throws(() => exportarOBJ(m, { textura: { ...textura, nombre: 'mi foto.jpg' } }), clave('textura'));
  assert.throws(() => exportarGLB(m, { textura: { ...textura, bytes: new Uint8Array(0) } }), clave('textura'));
  assert.throws(() => exportarGLB(m, { textura: { ...textura, tipo: 'image/gif' } }), clave('textura'));
});

test('GLB de 77.000 vértices en menos de 100 ms', t => {
  const m = grilla(320, 240);
  exportarGLB(m);   // calentamiento
  const tiempos = [];
  for (let i = 0; i < 5; i++) {
    const inicio = performance.now();
    exportarGLB(m);
    tiempos.push(performance.now() - inicio);
  }
  const mediana = tiempos.sort((a, b) => a - b)[2];
  const conTextura = performance.now();
  exportarGLB(m, { textura });
  t.diagnostic(`${m.posiciones.length / 3} vértices, ${m.indices.length / 3} triángulos: ${mediana.toFixed(2)} ms sin textura, ${(performance.now() - conTextura).toFixed(2)} ms con textura`);
  exigirTiempo(t, mediana, 100);
});
