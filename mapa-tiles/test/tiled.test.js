import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateSync, gzipSync } from 'node:zlib';
import { importarTMJ } from '@greenborn/mapa-tiles/tiled';
import { importarTMX } from '@greenborn/mapa-tiles/tiled/tmx';
import { decodificarGids } from '../src/tiled/datos.js';

const leer = nombre => readFileSync(new URL(`recursos/tiled/${nombre}`, import.meta.url), 'utf8');
const conTipo = tipo => async ruta => {
  assert.equal(ruta, 'tiles/terreno.ts');
  return leer(`terreno.${tipo}`);
};
const celda = (modelo, capa, tx, ty) => {
  const chunk = modelo.capas[capa].chunks.find(c => c.cx === tx >> 5 && c.cy === ty >> 5);
  return chunk === undefined ? 0 : chunk.datos[((ty & 31) << 5) | (tx & 31)];
};
const H = 0x8000, V = 0x4000, D = 0x2000;
const conError = (codigo, patron) => e => e.codigo === codigo && (patron === undefined || patron.test(e.message));

/** Mapa mínimo de una fila, para probar casos sueltos. */
const minimo = (gids, extra = {}) => ({
  orientation: 'orthogonal', width: gids.length, height: 1, tilewidth: 16, tileheight: 16,
  tilesets: [{ firstgid: 1, name: 't', tilewidth: 16, tileheight: 16, tilecount: 4, image: 't.png' }],
  layers: [{ type: 'tilelayer', name: 'c', width: gids.length, height: 1, data: gids }],
  ...extra,
});

test('el mismo mapa en .tmj y .tmx da modelos iguales, con tileset .tsj o .tsx', async () => {
  const modelo = await importarTMJ(leer('mapa.tmj'), { resolver: conTipo('tsj') });
  assert.deepEqual(await importarTMX(leer('mapa.tmx'), { resolver: conTipo('tsx') }), modelo);
  assert.deepEqual(await importarTMX(leer('mapa.tmx'), { resolver: conTipo('tsj') }), modelo);
  assert.deepEqual(await importarTMJ(JSON.parse(leer('mapa.tmj')), { resolver: async () => JSON.parse(leer('terreno.tsj')) }), modelo);
  assert.deepEqual(structuredClone(modelo), modelo);
});

test('contenido del mapa finito: volteos, grupos, tilesets, objetos e imagen', async () => {
  const m = await importarTMJ(leer('mapa.tmj'), { resolver: conTipo('tsj') });
  assert.deepEqual(m.proyeccion, { tipo: 'ortogonal', anchoTile: 16, altoTile: 16, lado: 0, eje: 'y', indice: 'impar' });
  assert.deepEqual(m.limites, { x: 0, y: 0, ancho: 4, alto: 3 });
  assert.deepEqual([0, 1, 2, 3].map(x => celda(m, 0, x, 0)), [1, 1 | H, 2 | V, 2 | D]);
  // El tile 9 es de 16 x 32: la diagonal se descarta.
  assert.deepEqual([0, 1, 2, 3].map(x => celda(m, 0, x, 2)), [9, 9, 0, 1 | H | V]);
  assert.equal(celda(m, 1, 3, 2), 8);

  const techo = m.capas[1];
  assert.equal(techo.nombre, 'techo');
  assert.equal(techo.visible, false);
  assert.ok(Math.abs(techo.opacidad - 0.2) < 1e-12);
  assert.equal(techo.tinte, 0xff8080);
  assert.deepEqual([techo.desplazamientoX, techo.desplazamientoY, techo.parallaxX, techo.parallaxY], [11, 5, 0.5, 2]);
  assert.deepEqual(techo.propiedades, { z: 1.5 });

  assert.deepEqual(m.tilesets[0], {
    nombre: 'terreno', ruta: 'img/terreno.png', primerId: 1, cantidad: 8, anchoTile: 16, altoTile: 16, margen: 1, espaciado: 2,
    propiedades: { 0: { solido: true, costo: 3, clase: 'suelo' } },
  });
  assert.equal(m.tilesets[1].primerId, 9);
  assert.equal(m.tilesets[1].ruta, 'altos.png');
  assert.deepEqual(m.animaciones, [{ id: 5, cuadros: [{ id: 5, ms: 200 }, { id: 6, ms: 250 }] }]);
  assert.deepEqual(m.imagenes, [{
    nombre: 'cielo', ruta: 'cielo.png', x: 0, y: -8, parallaxX: 0.5, parallaxY: 1, repetirX: true, repetirY: false, opacidad: 1, orden: -0.5,
  }]);
  assert.deepEqual(m.propiedades, { titulo: 'Prueba <1> & "dos"' });

  assert.deepEqual(m.objetos.map(o => o.forma), ['rect', 'punto', 'poligono', 'tile']);
  assert.deepEqual(m.objetos[0], {
    id: 1, nombre: 'zona', clase: 'trampa', capa: 'cosas', forma: 'rect', x: 8, y: 4, ancho: 16, alto: 8, rotacion: Math.PI / 2,
    celda: 0, puntos: [], propiedades: {},
  });
  assert.deepEqual(m.objetos[2].puntos, [0, 0, 16, 0, 16, 8]);
  assert.equal(m.objetos[3].celda, 2 | H);
  assert.deepEqual([m.objetos[3].x, m.objetos[3].y], [32, 48]);
  assert.ok(m.avisos.some(a => a.includes('texto')));
  assert.ok(m.avisos.some(a => a.includes('diagonal')));
});

test('infinito isométrico con coordenadas negativas y conversión de objetos', async () => {
  const m = await importarTMJ(leer('infinito.tmj'));
  assert.deepEqual(await importarTMX(leer('infinito.tmx')), m);
  assert.equal(m.limites, null);
  assert.deepEqual(m.capas[0].chunks.map(c => [c.cx, c.cy]), [[-2, -1], [-1, -1], [0, -1], [-1, 0], [0, 0]]);
  assert.deepEqual([celda(m, 0, -34, -2), celda(m, 0, -33, -2), celda(m, 0, -34, -1), celda(m, 0, -33, -1)], [1, 2, 3, 4]);
  assert.equal(celda(m, 0, 0, 0), 2);
  assert.equal(celda(m, 0, 1, 0), 3);   // diagonal descartada: 64 x 32
  // (64, 32) en Tiled son 2 tiles en x y 1 en y.
  assert.deepEqual([m.objetos[0].x, m.objetos[0].y], [32, 48]);
  assert.deepEqual([m.objetos[1].x, m.objetos[1].y], [0, 48]);   // ancla abajo a la izquierda
});

test('cada codificación da los mismos gids', async () => {
  const gids = Array.from({ length: 300 }, (_, i) => (i % 3 === 0 ? 0x80000000 : 0) + (i % 5));
  const bytes = Buffer.alloc(gids.length * 4);
  gids.forEach((g, i) => bytes.writeUInt32LE(g, i * 4));
  const esperado = Uint32Array.from(gids);
  const casos = [
    [gids, undefined, undefined],
    [gids.join(',\n') + '\n', 'csv', undefined],
    [bytes.toString('base64'), 'base64', ''],
    [`\n   ${gzipSync(bytes).toString('base64')}\n  `, 'base64', 'gzip'],
    [deflateSync(bytes).toString('base64'), 'base64', 'zlib'],
  ];
  for (const [datos, codificacion, compresion] of casos) {
    assert.deepEqual(await decodificarGids(datos, { codificacion, compresion, cantidad: 300 }), esperado, `${codificacion} ${compresion}`);
  }
  // Y a través de los dos importadores.
  const limpios = [1, 0, 4, 2];
  const b = Buffer.alloc(16);
  limpios.forEach((g, i) => b.writeUInt32LE(g, i * 4));
  const referencia = await importarTMJ(minimo(limpios));
  for (const [compresion, comprimir] of [['', x => x], ['gzip', gzipSync], ['zlib', deflateSync]]) {
    const data = comprimir(b).toString('base64');
    const mapa = minimo(limpios);
    Object.assign(mapa.layers[0], { data, encoding: 'base64', compression: compresion });
    assert.deepEqual(await importarTMJ(mapa), referencia);
    const tmx = `<map orientation="orthogonal" width="4" height="1" tilewidth="16" tileheight="16">
      <tileset firstgid="1" name="t" tilewidth="16" tileheight="16" tilecount="4"><image source="t.png"/></tileset>
      <layer name="c" width="4" height="1"><data encoding="base64" compression="${compresion}">${data}</data></layer></map>`;
    assert.deepEqual(await importarTMX(tmx), referencia);
  }
});

test('datos hostiles o dañados', async () => {
  const opciones = { codificacion: 'base64', compresion: 'gzip', cantidad: 4 };
  const bomba = gzipSync(Buffer.alloc(10_000)).toString('base64');
  await assert.rejects(decodificarGids(bomba, opciones), conError('TILED_INVALIDO'));
  await assert.rejects(decodificarGids('AAAA', opciones), conError('TILED_INVALIDO'));
  await assert.rejects(decodificarGids('!!!', opciones), conError('TILED_INVALIDO'));
  await assert.rejects(decodificarGids('AAAA', { ...opciones, compresion: 'zstd' }), conError('TILED_NO_SOPORTADO', /zstd/));
  await assert.rejects(decodificarGids([1, 2], { cantidad: 3 }), conError('TILED_INVALIDO'));
  await assert.rejects(decodificarGids('1,x', { codificacion: 'csv', cantidad: 2 }), conError('TILED_INVALIDO'));
  const enorme = minimo([1]);
  Object.assign(enorme.layers[0], { width: 100_000, height: 100_000 });
  await assert.rejects(importarTMJ(enorme), conError('TILED_INVALIDO', /máximo de celdas/));
  await assert.rejects(importarTMJ(minimo([99])), conError('TILED_INVALIDO', /gid 99/));
  await assert.rejects(importarTMJ('{'), conError('TILED_INVALIDO'));
  await assert.rejects(importarTMJ(minimo([1], { orientation: 'oblique' })), conError('TILED_NO_SOPORTADO', /oblique/));
});

test('tileset externo sin resolver da un error que nombra la ruta', async () => {
  await assert.rejects(importarTMJ(leer('mapa.tmj')), conError('OPCION_INVALIDA', /tiles\/terreno\.ts/));
  await assert.rejects(importarTMX(leer('mapa.tmx')), conError('OPCION_INVALIDA', /tiles\/terreno\.ts/));
});

test('XML malformado da TILED_INVALIDO', async () => {
  const malos = [
    '', 'hola', '<map>', '<map></mapa>', '<map a=1/>', '<map a="1" a="2"/>', '<map a="&nada;"/>', '<map a="x/>',
    '<map/><map/>', '<!-- sin cerrar', '<map><![CDATA[x</map>', '<!DOCTYPE map [<!ENTITY e SYSTEM "file:///etc/passwd">]><map orientation="&e;"/>',
    '<otro/>', '<a>'.repeat(5000),
  ];
  for (const xml of malos) await assert.rejects(importarTMX(xml), conError('TILED_INVALIDO'), xml.slice(0, 80));
});

test('hexagonal y escalonada: proyección y rotaciones ignoradas', async () => {
  const hex = await importarTMJ(minimo([1 + 0x20000000, 2 + 0x10000000, 3 + 0x80000000], {
    orientation: 'hexagonal', staggeraxis: 'x', staggerindex: 'even', hexsidelength: 8,
  }));
  assert.deepEqual(hex.proyeccion, { tipo: 'hexagonal', anchoTile: 16, altoTile: 16, lado: 8, eje: 'x', indice: 'par' });
  assert.deepEqual([0, 1, 2].map(x => celda(hex, 0, x, 0)), [1, 2, 3 | H]);
  assert.ok(hex.avisos.some(a => a.includes('120')));
  const escalonada = await importarTMJ(minimo([1], { orientation: 'staggered', staggeraxis: 'y', staggerindex: 'odd', renderorder: 'left-up' }));
  assert.equal(escalonada.proyeccion.lado, 0);
  assert.ok(escalonada.avisos.some(a => a.includes('renderorder')));
});

test('más de 8191 tiles: se compactan los usados', async () => {
  const mapa = minimo([9000, 1, 0], {
    tilesets: [{
      firstgid: 1, name: 'grande', tilewidth: 16, tileheight: 16, tilecount: 10000, image: 'g.png',
      tiles: [{ id: 8999, animation: [{ tileid: 8999, duration: 100 }, { tileid: 9500, duration: 100 }] },
        { id: 5, properties: [{ name: 'a', value: 'no usado' }] }, { id: 0, properties: [{ name: 'a', value: 'usado' }] }],
    }],
  });
  const m = await importarTMJ(mapa);
  assert.deepEqual([0, 1].map(x => celda(m, 0, x, 0)), [2, 1]);
  assert.deepEqual(m.animaciones, [{ id: 2, cuadros: [{ id: 2, ms: 100 }, { id: 3, ms: 100 }] }]);
  assert.equal(m.tilesets[0].cantidad, 3);
  assert.deepEqual(m.tilesets[0].idsLocales, Uint32Array.of(0, 8999, 9500));
  assert.deepEqual(m.tilesets[0].propiedades, { 0: { a: 'usado' } });

  const demasiados = minimo(Array.from({ length: 8192 }, (_, i) => i + 1));
  demasiados.tilesets[0].tilecount = 9000;
  await assert.rejects(importarTMJ(demasiados), conError('TILED_NO_SOPORTADO', /8192/));
});

test('tilesets de imágenes sueltas se ignoran con aviso', async () => {
  const mapa = minimo([1, 5]);
  mapa.tilesets.push({ firstgid: 5, name: 'sueltas', tilewidth: 16, tileheight: 16, tiles: [{ id: 0, image: 'a.png' }] });
  const m = await importarTMJ(mapa);
  assert.deepEqual([0, 1].map(x => celda(m, 0, x, 0)), [1, 0]);
  assert.equal(m.tilesets.length, 1);
  assert.ok(m.avisos.some(a => a.includes('imágenes sueltas')));
});
