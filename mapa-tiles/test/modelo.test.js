import test from 'node:test';
import assert from 'node:assert/strict';
import { compactarModelo, crearMapaDesdeModelo, validarModelo } from '@greenborn/mapa-tiles';
import { hexagonal, isometrica, isometricaEscalonada, ortogonal } from '@greenborn/mapa-tiles/proyecciones';

const H = 0x8000, D = 0x2000;
const chunk = (cx, cy, celdas) => {
  const datos = new Uint16Array(1024);
  for (const [i, v] of Object.entries(celdas)) datos[i] = v;
  return { cx, cy, datos };
};
const capa = (nombre, chunks, extra = {}) => ({
  nombre, visible: true, opacidad: 1, tinte: 0xffffff, parallaxX: 1, parallaxY: 1,
  desplazamientoX: 0, desplazamientoY: 0, propiedades: {}, chunks, ...extra,
});
const tileset = (nombre, primerId, cantidad, propiedades = {}) => ({
  nombre, ruta: `${nombre}.png`, primerId, cantidad, anchoTile: 16, altoTile: 16, margen: 0, espaciado: 0, propiedades,
});
const base = (extra = {}) => ({
  proyeccion: { tipo: 'ortogonal', anchoTile: 16, altoTile: 16, lado: 0, eje: 'y', indice: 'impar' },
  limites: null,
  capas: [capa('suelo', [chunk(0, 0, { 0: 3, 1: 12 | H })])],
  imagenes: [], tilesets: [tileset('a', 1, 10), tileset('b', 11, 10)], animaciones: [], objetos: [],
  propiedades: {}, avisos: [], ...extra,
});
const conRuta = (codigo, patron) => e => e.codigo === codigo && patron.test(e.message);

test('validarModelo devuelve el mismo modelo y nombra la ruta del campo que falla', () => {
  const modelo = base();
  assert.equal(validarModelo(modelo), modelo);
  const casos = [
    [m => { m.capas[0].chunks[0].datos = new Uint16Array(4); }, /capas\[0\]\.chunks\[0\]\.datos/],
    [m => { m.capas[0].chunks.push(chunk(0, 0, {})); }, /capas\[0\]\.chunks/],
    [m => { m.proyeccion.tipo = 'otra'; }, /proyeccion\.tipo/],
    [m => { m.limites = { x: 0, y: 0, ancho: 0, alto: 1 }; }, /limites\.ancho/],
    [m => { m.tilesets[1].cantidad = 9000; }, /tilesets\[1\]\.cantidad/],
    [m => { m.tilesets[0].idsLocales = [0]; }, /tilesets\[0\]\.idsLocales/],
    [m => { m.animaciones = [{ id: 1, cuadros: [] }]; }, /animaciones\[0\]\.cuadros/],
    [m => { m.objetos = [null]; }, /objetos\[0\]/],
    [m => { delete m.avisos; }, /avisos/],
  ];
  for (const [romper, patron] of casos) {
    const roto = base();
    romper(roto);
    assert.throws(() => validarModelo(roto), conRuta('MODELO_INVALIDO', patron));
  }
  assert.throws(() => validarModelo(null), conRuta('MODELO_INVALIDO', /modelo/));
});

test('compactarModelo renumera en orden ascendente y reescribe todo sin tocar el original', () => {
  const objeto = {
    id: 1, nombre: '', clase: '', capa: 'o', forma: 'tile', x: 0, y: 0, ancho: 16, alto: 16, rotacion: 0,
    celda: 15 | D, puntos: [], propiedades: {},
  };
  const modelo = base({
    tilesets: [tileset('a', 1, 10, { 2: { p: 'tres' }, 4: { p: 'cinco' } }), tileset('b', 11, 10, { 1: { p: 'doce' } }), tileset('c', 21, 4)],
    animaciones: [
      { id: 3, cuadros: [{ id: 3, ms: 10 }, { id: 7, ms: 20 }] },
      { id: 9, cuadros: [{ id: 9, ms: 10 }, { id: 10, ms: 10 }] },
    ],
    objetos: [objeto],
  });
  const copia = structuredClone(modelo);
  const { modelo: c, idsOriginales } = compactarModelo(modelo);
  assert.deepEqual(modelo, copia);
  assert.deepEqual(idsOriginales, Uint32Array.of(0, 3, 7, 12, 15));
  assert.deepEqual(Array.from(c.capas[0].chunks[0].datos.subarray(0, 3)), [1, 3 | H, 0]);
  assert.equal(c.objetos[0].celda, 4 | D);
  assert.deepEqual(c.animaciones, [{ id: 1, cuadros: [{ id: 1, ms: 10 }, { id: 2, ms: 20 }] }]);
  assert.deepEqual(c.tilesets.map(t => [t.nombre, t.primerId, t.cantidad, [...t.idsLocales]]), [['a', 1, 2, [2, 6]], ['b', 3, 2, [1, 4]]]);
  assert.deepEqual(c.tilesets[0].propiedades, { 0: { p: 'tres' } });
  assert.deepEqual(c.tilesets[1].propiedades, { 0: { p: 'doce' } });
  validarModelo(c);

  // Compactar dos veces conserva los ids locales originales.
  c.capas[0].chunks[0].datos[0] = 0;
  c.objetos = [];
  const otra = compactarModelo(c).modelo;
  assert.deepEqual(otra.tilesets.map(t => [t.nombre, t.primerId, [...t.idsLocales]]), [['b', 1, [1]]]);
  assert.deepEqual(otra.tilesets[0].propiedades, { 0: { p: 'doce' } });
});

test('crearMapaDesdeModelo carga capas y chunks, con coordenadas negativas', () => {
  const modelo = base({
    capas: [
      capa('suelo', [chunk(-1, -1, { 1023: 5 }), chunk(1, 0, { 0: 6 | H })]),
      capa('techo', [], { opacidad: 0.5, visible: false, tinte: 0x112233, parallaxX: 2, desplazamientoY: 4 }),
    ],
  });
  const mapa = crearMapaDesdeModelo(modelo, { proyeccion: ortogonal({ anchoTile: 16, altoTile: 16 }) });
  assert.equal(mapa.limites, null);
  assert.equal(mapa.obtenerCelda(0, -1, -1), 5);
  assert.equal(mapa.obtenerCelda(0, 32, 0), 6 | H);
  const techo = mapa.capa('techo');
  assert.deepEqual([techo.opacidad, techo.visible, techo.tinte, techo.parallaxX, techo.desplazamientoY], [0.5, false, 0x112233, 2, 4]);
});

test('crearMapaDesdeModelo usa las tablas del atlas y respeta los límites', () => {
  const opacos = new Uint8Array(8192), animados = new Uint8Array(8192);
  animados[3] = 1;
  const modelo = base({ limites: { x: 0, y: 0, ancho: 1, alto: 1 } });
  const mapa = crearMapaDesdeModelo(modelo, { proyeccion: ortogonal({ anchoTile: 16, altoTile: 16 }), atlas: { opacos, animados } });
  assert.equal(mapa.obtenerCelda(0, 1, 0), 0);
  assert.equal(mapa.almacen.banderas[mapa.indiceChunk(0, 0, 0)], 2);
});

test('crearMapaDesdeModelo exige la proyección del modelo', () => {
  const medidas = { anchoTile: 32, altoTile: 28 };
  const de = (tipo, extra = {}) => base({ proyeccion: { tipo, ...medidas, lado: 0, eje: 'y', indice: 'impar', ...extra } });
  assert.throws(() => crearMapaDesdeModelo(base(), {}), e => e.codigo === 'OPCION_INVALIDA');
  assert.throws(() => crearMapaDesdeModelo(base(), { proyeccion: ortogonal(medidas) }), e => e.codigo === 'OPCION_INVALIDA');
  assert.throws(() => crearMapaDesdeModelo(de('ortogonal'), { proyeccion: isometrica(medidas) }), e => e.codigo === 'OPCION_INVALIDA');
  crearMapaDesdeModelo(de('isometrica'), { proyeccion: isometrica(medidas) });
  for (const eje of ['x', 'y']) {
    const hex = de('hexagonal', { lado: 14, eje, indice: 'par' });
    crearMapaDesdeModelo(hex, { proyeccion: hexagonal({ ...medidas, lado: 14, eje, indice: 'par' }) });
    for (const otra of [{ lado: 12, eje, indice: 'par' }, { lado: 14, eje, indice: 'impar' }]) {
      assert.throws(() => crearMapaDesdeModelo(hex, { proyeccion: hexagonal({ ...medidas, ...otra }) }), e => e.codigo === 'OPCION_INVALIDA');
    }
    crearMapaDesdeModelo(de('hexagonal', { eje }), { proyeccion: isometricaEscalonada({ ...medidas, eje }) });
  }
});
