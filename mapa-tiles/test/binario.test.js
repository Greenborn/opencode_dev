import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { codificarMapa, decodificarMapa, leerChunk, leerIndice } from '@greenborn/mapa-tiles/binario';
import { importarTMJ } from '@greenborn/mapa-tiles/tiled';
import { compactarModelo } from '@greenborn/mapa-tiles';
import { crearAzar } from './ayudas/azar.js';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

const llenar = fn => Uint16Array.from({ length: 1024 }, (_, i) => fn(i));
const capa = (nombre, chunks) => ({
  nombre, visible: true, opacidad: 1, tinte: 0xffffff, parallaxX: 1, parallaxY: 1,
  desplazamientoX: 0, desplazamientoY: 0, propiedades: {}, chunks,
});
const base = (capas, extra = {}) => ({
  proyeccion: { tipo: 'ortogonal', anchoTile: 16, altoTile: 16, lado: 0, eje: 'y', indice: 'impar' },
  limites: null, capas, imagenes: [], tilesets: [], animaciones: [], objetos: [], propiedades: {}, avisos: [], ...extra,
});
const invalido = e => e.codigo === 'BINARIO_INVALIDO';

/** Chunks constantes, ruidosos y con tramos, ya en el orden del índice. */
function variado() {
  const azar = crearAzar(7);
  const chunks = [
    { cx: 0, cy: -2, datos: llenar(() => 0x8005) },
    { cx: -3, cy: 1, datos: llenar(() => Math.floor(azar() * 65536)) },
    { cx: 4, cy: 1, datos: llenar(i => (i >> 7) + 1) },
  ];
  return base([capa('a', chunks), capa('ñandú', [{ cx: 0, cy: 0, datos: llenar(i => i < 5 ? 9 : 0) }]), capa('vacía', [])], {
    limites: { x: -100, y: -100, ancho: 400, alto: 300 },
    tilesets: [{
      nombre: 't', ruta: 't.png', primerId: 1, cantidad: 2, anchoTile: 16, altoTile: 16, margen: 0, espaciado: 0,
      propiedades: { 1: { solido: true } }, idsLocales: Uint32Array.of(4, 9),
    }],
    animaciones: [{ id: 1, cuadros: [{ id: 1, ms: 100 }] }],
    propiedades: { título: 'x' },
  });
}

test('ida y vuelta exacta, con ArrayBuffer o vista desalineada', () => {
  const modelo = variado();
  const buffer = codificarMapa(modelo);
  assert.ok(buffer instanceof ArrayBuffer);
  assert.deepEqual(decodificarMapa(buffer), modelo);
  const corrido = new Uint8Array(buffer.byteLength + 3);
  corrido.set(new Uint8Array(buffer), 3);
  assert.deepEqual(decodificarMapa(corrido.subarray(3)), modelo);
});

test('un mapa importado de Tiled y compactado sobrevive la ida y vuelta', async () => {
  const leer = nombre => readFileSync(new URL(`recursos/tiled/${nombre}`, import.meta.url), 'utf8');
  for (const nombre of ['mapa.tmj', 'infinito.tmj']) {
    const importado = await importarTMJ(leer(nombre), { resolver: async () => leer('terreno.tsj') });
    for (const modelo of [importado, compactarModelo(importado).modelo]) {
      const vuelta = decodificarMapa(codificarMapa(modelo));
      // Los chunks vacíos no se guardan; el resto vuelve igual.
      assert.deepEqual(vuelta, modelo);
    }
  }
});

test('elige la codificación más chica y ante empate el número menor; no guarda chunks vacíos', () => {
  const tramos = n => llenar(i => i < n - 1 ? i + 1 : 5000);
  const casos = [llenar(() => 3), tramos(2), tramos(511), tramos(512), tramos(600), llenar(() => 0)];
  const buffer = codificarMapa(base([capa('a', casos.map((datos, cx) => ({ cx, cy: 0, datos })))]));
  assert.deepEqual(leerIndice(buffer).chunks.map(c => [c.cx, c.codificacion, c.largo]),
    [[0, 0, 2], [1, 2, 8], [2, 2, 2044], [3, 1, 2048], [4, 1, 2048]]);
});

test('layout byte a byte de un mapa chico escrito a mano', () => {
  const modelo = base([capa('a', [{ cx: 1, cy: 0, datos: llenar(i => i < 3 ? 7 : 2) }, { cx: -1, cy: -1, datos: llenar(() => 0x0102) }])], {
    proyeccion: { tipo: 'hexagonal', anchoTile: 32, altoTile: 28, lado: 14, eje: 'x', indice: 'par' },
    limites: { x: -64, y: -32, ancho: 128, alto: 96 },
  });
  const json = new TextEncoder().encode(JSON.stringify({ ...modelo, capas: [{ ...modelo.capas[0], chunks: undefined }] }));
  const u32 = v => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24];
  const u16 = v => [v & 255, v >>> 8 & 255];
  const f32 = v => [...new Uint8Array(Float32Array.of(v).buffer)];
  const esperado = [
    0x47, 0x42, 0x54, 0x4d, 1, 0, 0, 0, 2, 0, 0, 1, ...f32(32), ...f32(28), ...f32(14),
    ...u32(-64), ...u32(-32), ...u32(128), ...u32(96),
    ...u32(2), ...u32(64), ...u32(96), ...u32(106), ...u32(json.length), ...u32(0),
    ...u32(-1), ...u32(-1), ...u32(0), ...u16(2), 0, 0,
    ...u32(1), ...u32(0), ...u32(2), ...u16(8), 0, 2,
    2, 1,
    ...u16(3), ...u16(7), ...u16(1021), ...u16(2),
    ...json,
  ];
  assert.deepEqual([...new Uint8Array(codificarMapa(modelo))], esperado);
});

test('leerIndice solo necesita cabecera e índice; leerChunk lee un chunk suelto sin asignar', () => {
  const modelo = variado();
  const bytes = new Uint8Array(codificarMapa(modelo));
  const indice = leerIndice(bytes.slice(0, 64 + 4 * 16));
  assert.deepEqual(indice.proyeccion, modelo.proyeccion);
  assert.deepEqual(indice.limites, modelo.limites);
  assert.equal(indice.chunks.length, 4);
  const destino = new Uint16Array(1024);
  for (const [i, { desde, largo, codificacion }] of indice.chunks.entries()) {
    const suelto = bytes.slice(desde, desde + largo);
    assert.equal(leerChunk(suelto, 0, codificacion, destino), largo);
    if (i < 3) assert.deepEqual(destino, modelo.capas[0].chunks[i].datos);
  }
  const rle = indice.chunks[2];
  assert.equal(rle.codificacion, 2);
  assert.ok(bytesPorLlamada(() => leerChunk(bytes, rle.desde, 2, destino)) < SIN_ASIGNACIONES);
});

test('rechaza firma, versión, secciones fuera del archivo y RLE que no suma 1024', () => {
  const bytes = new Uint8Array(codificarMapa(variado()));
  const con = cambiar => {
    const copia = bytes.slice();
    cambiar(new DataView(copia.buffer), copia);
    return copia;
  };
  const rle = leerIndice(bytes).chunks[2].desde;
  for (const roto of [
    con(v => v.setUint32(0, 1, true)),
    con(v => v.setUint16(4, 2, true)),
    con(v => v.setUint32(40, 0xffffffff, true)),
    con(v => v.setUint32(52, 0xfffffff0, true)),
    con(v => v.setUint32(56, bytes.length, true)),
    con(v => v.setUint16(rle, 0, true)),
    con(v => v.setUint16(rle, 1000, true)),
    bytes.slice(0, 63),
    bytes.slice(0, bytes.length - 1),
  ]) assert.throws(() => decodificarMapa(roto), invalido);
  assert.throws(() => decodificarMapa('texto'), invalido);
  assert.throws(() => leerChunk(bytes, 0, 9, new Uint16Array(1024)), invalido);
});

test('500 archivos corrompidos al azar terminan en BINARIO_INVALIDO o en un modelo válido', t => {
  // Los rechazos del JSON y del modelo se registran en consola; acá se capturan para no inundar la salida.
  const registro = t.mock.method(console, 'log', () => {});
  const original = new Uint8Array(codificarMapa(variado()));
  const indice = leerIndice(original);
  const azar = crearAzar(11);
  const entre = n => Math.floor(azar() * n);
  let validos = 0, rechazados = 0;
  for (let k = 0; k < 500; k++) {
    let bytes = original.slice();
    // Un tercio en la cabecera y el índice, un tercio en el JSON y el resto en cualquier parte.
    const desde = k % 3 === 1 ? indice.inicioJson : 0;
    const largo = k % 3 === 0 ? 128 : bytes.length - desde;
    for (let n = 1 + entre(6); n > 0; n--) bytes[desde + entre(largo)] = entre(256);
    if (k % 7 === 0) bytes = bytes.slice(0, entre(bytes.length));
    try {
      const modelo = decodificarMapa(bytes);
      assert.ok(Array.isArray(modelo.capas));
      validos++;
    } catch (error) {
      assert.equal(error.codigo, 'BINARIO_INVALIDO', error.stack);
      rechazados++;
    }
  }
  assert.equal(validos + rechazados, 500);
  assert.ok(rechazados > 100 && validos > 0, `${validos} / ${rechazados}`);
  assert.ok(registro.mock.callCount() > 0);
});

test('un mapa de 1024 x 1024 se decodifica en menos de 60 ms', () => {
  const chunks = [];
  for (let cy = 0; cy < 32; cy++) for (let cx = 0; cx < 32; cx++) chunks.push({ cx, cy, datos: llenar(i => (i >> 3) + cx + 1) });
  const buffer = codificarMapa(base([capa('a', chunks)]));
  const tiempos = [0, 1, 2, 3, 4].map(() => {
    const inicio = performance.now();
    decodificarMapa(buffer);
    return performance.now() - inicio;
  });
  assert.ok(Math.min(...tiempos) < 60, `${tiempos}`);
});
