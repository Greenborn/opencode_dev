import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarAtlas, crearAtlas, planificarAtlas } from '@greenborn/mapa-tiles/atlas';
import { empaquetarEstantes, ubicarTile } from '../src/atlas/plan.js';
import { crearAzar } from './ayudas/azar.js';

const codigo = c => e => e.codigo === c;

// Lienzo, bitmap y fetch falsos: registran drawImage, close y decodificaciones.
const registro = { dibujos: [], cerrados: 0, decodificados: 0, lecturas: 0 };
class LienzoFalso {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.alfa = 255;
    this.ctx = {
      drawImage: (...args) => registro.dibujos.push({ lienzo: this, args }),
      getImageData: (x, y, w, h) => {
        registro.lecturas++;
        return { data: new Uint8ClampedArray(w * h * 4).fill(this.alfa) };
      },
    };
  }
  getContext() { return this.ctx; }
}
globalThis.OffscreenCanvas = LienzoFalso;
globalThis.createImageBitmap = async (blob, opciones) => {
  assert.deepEqual(opciones, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
  const texto = await blob.text();
  if (texto === 'roto') throw new Error('no decodifica');
  const [width, height] = texto.split('x').map(Number);
  registro.decodificados++;
  return { width, height, close() { registro.cerrados++; } };
};
const imagen = (w, h) => new Blob([`${w}x${h}`]);
function reiniciar() {
  Object.assign(registro, { dibujos: [], cerrados: 0, decodificados: 0, lecturas: 0 });
}
const tileset = (w, h, extra = {}) => ({ origen: imagen(w, h), anchoTile: 32, altoTile: 32, ...extra });

function comprobarGrilla(plan, anchoTile, altoTile, cantidad) {
  const vistos = new Set(), lugar = [0, 0, 0];
  for (let id = 1; id <= cantidad; id++) {
    ubicarTile(plan, id, lugar);
    const [x, y, pagina] = lugar;
    assert.ok(x >= 0 && y >= 0 && x + anchoTile <= plan.anchoPagina && y + altoTile <= plan.altoPagina, `id ${id} fuera de la página`);
    assert.ok(pagina < plan.paginas);
    assert.equal(x % plan.pasoX + y % plan.pasoY, 0);
    vistos.add(`${x},${y},${pagina}`);
  }
  assert.equal(vistos.size, cantidad, 'hay tiles superpuestos');
}

test('plan: un tile ocupa una página de ese tile', () => {
  const p = planificarAtlas({ anchoTile: 32, altoTile: 32, cantidad: 1 });
  assert.deepEqual(p, { pasoX: 32, pasoY: 32, bitsColumnas: 0, bitsFilas: 0, paginas: 1, anchoPagina: 32, altoPagina: 32, nivelesMip: 0, bytesGpu: 4096 });
});

test('plan: queda casi cuadrada y el paso es múltiplo de 2^nivelesMip', () => {
  const p = planificarAtlas({ anchoTile: 32, altoTile: 32, cantidad: 256 });
  assert.deepEqual([p.anchoPagina, p.altoPagina, p.paginas], [512, 512, 1]);
  const q = planificarAtlas({ anchoTile: 24, altoTile: 24, cantidad: 100, nivelesMip: 4 });
  assert.equal(q.pasoX, 32);
  assert.equal(q.pasoY, 32);
  assert.equal(q.bytesGpu, Math.ceil(q.anchoPagina * q.altoPagina * 4 * q.paginas * 4 / 3));
  comprobarGrilla(q, 24, 24, 100);
});

test('plan: tiles de 24 x 24, 8.191 tiles y ladoMaximo 256', () => {
  for (const [lado, cantidad, ladoMaximo] of [[24, 300, 2048], [32, 8191, 2048], [32, 8191, 256], [24, 8191, 256], [16, 5000, 256]]) {
    const p = planificarAtlas({ anchoTile: lado, altoTile: lado, cantidad, ladoMaximo });
    assert.ok(p.anchoPagina <= ladoMaximo && p.altoPagina <= ladoMaximo);
    assert.equal(p.paginas, Math.ceil(cantidad / 2 ** (p.bitsColumnas + p.bitsFilas)));
    comprobarGrilla(p, lado, lado, cantidad);
  }
});

test('plan: errores', () => {
  assert.throws(() => planificarAtlas({ anchoTile: 32, altoTile: 32, cantidad: 8192 }), e => e.codigo === 'ATLAS_DEMASIADOS_TILES' && e.message.includes('compactarModelo'));
  assert.throws(() => planificarAtlas({ anchoTile: 300, altoTile: 32, cantidad: 1, ladoMaximo: 256 }), codigo('ATLAS_NO_ENTRA'));
  assert.throws(() => planificarAtlas({ anchoTile: 256, altoTile: 256, cantidad: 300, ladoMaximo: 256 }), codigo('ATLAS_NO_ENTRA'));
  for (const extra of [{ anchoTile: 0 }, { cantidad: 1.5 }, { nivelesMip: 5 }]) {
    assert.throws(() => planificarAtlas({ anchoTile: 32, altoTile: 32, cantidad: 1, ...extra }), codigo('OPCION_INVALIDA'));
  }
});

test('estantes: 500 rectángulos sin solapes, alineados y separados', () => {
  const azar = crearAzar(7);
  const rects = Array.from({ length: 500 }, () => ({ ancho: 1 + Math.floor(azar() * 90), alto: 1 + Math.floor(azar() * 90) }));
  for (const multiplo of [1, 4]) {
    const { posiciones, paginas } = empaquetarEstantes(rects, 512, 256, multiplo);
    const cajas = rects.map((r, i) => ({ ...r, ...posiciones[i] }));
    for (const [i, a] of cajas.entries()) {
      assert.ok(a.x + a.ancho <= 512 && a.y + a.alto <= 256 && a.pagina < paginas);
      assert.equal(a.x % multiplo + a.y % multiplo, 0);
      for (const b of cajas.slice(i + 1)) {
        if (a.pagina !== b.pagina) continue;
        assert.ok(a.x + a.ancho + multiplo <= b.x || b.x + b.ancho + multiplo <= a.x
          || a.y + a.alto + multiplo <= b.y || b.y + b.alto + multiplo <= a.y, `solape con ${i}`);
      }
    }
  }
  assert.throws(() => empaquetarEstantes([{ ancho: 600, alto: 1 }], 512, 512, 1), codigo('ATLAS_NO_ENTRA'));
});

test('cargar: margen, espaciado, tile parcial y numeración corrida', async () => {
  reiniciar();
  // 2 + 3*32 + 2*1 + 2 = 102: entran 3 columnas; el alto 80 deja un tile parcial.
  const atlas = await cargarAtlas({ fuentes: [tileset(102, 80, { margen: 2, espaciado: 1 }), tileset(70, 32)] });
  assert.equal(atlas.cantidad, 3 * 2 + 2);
  const tiles = registro.dibujos.map(d => d.args);
  assert.equal(tiles.length, 8);
  assert.deepEqual(tiles[4].slice(1, 5), [35, 35, 32, 32]);
  assert.deepEqual(tiles[6].slice(1, 5), [0, 0, 32, 32]);
  const lugar = [0, 0, 0];
  ubicarTile(atlas.plan, 7, lugar);
  assert.deepEqual(tiles[6].slice(5, 7), lugar.slice(0, 2));
  assert.deepEqual([...atlas.marcos.slice(0, 8)], [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual([...atlas.marcos.slice(56, 64)], [lugar[0], lugar[1], 32, 32, 0, 0, -32, 0]);
  assert.equal(atlas.cantidadMarcos, 9);
  assert.equal(registro.cerrados, registro.decodificados);
  assert.equal(registro.lecturas, atlas.plan.paginas);
  assert.equal(atlas.opacos[1], 1);
  assert.equal(atlas.opacos[9], 0);
  assert.equal(atlas.anclaY, null);
});

test('cargar: sprites en páginas propias, con anclas por defecto y declaradas', async () => {
  reiniciar();
  const atlas = await cargarAtlas({
    fuentes: [tileset(32, 32)],
    sprites: [{ origen: imagen(200, 100), marcos: [{ x: 0, y: 0, ancho: 100, alto: 40 }, { x: 100, y: 0, ancho: 20, alto: 90, anclaX: 1, anclaY: 2 }] }],
  });
  assert.equal(atlas.plan.paginas, atlas.paginas.length);
  assert.equal(atlas.paginas.length, 2);
  assert.ok(atlas.plan.anchoPagina >= 100 && atlas.plan.altoPagina >= 90);
  assert.equal(atlas.marcoDeSprite(1), 3);
  const marco = i => [...atlas.marcos.slice(i * 8, i * 8 + 8)];
  assert.deepEqual(marco(2).slice(2), [100, 40, 1, -50, -40, 0]);
  assert.deepEqual(marco(3).slice(2), [20, 90, 1, 1, 2, 0]);
  assert.equal(registro.cerrados, 2);
});

test('cargar: por URL, recomponer repite la composición sin volver a descargar', async () => {
  reiniciar();
  let descargas = 0;
  globalThis.fetch = async () => { descargas++; return { ok: true, blob: async () => imagen(64, 32) }; };
  const atlas = await cargarAtlas({ fuentes: [tileset(0, 0, { origen: 't.png' })] });
  const antes = registro.dibujos.length;
  atlas.liberarPaginas();
  assert.equal(atlas.paginas, null);
  const paginas = await atlas.recomponer();
  assert.equal(atlas.paginas, paginas);
  assert.equal(registro.dibujos.length, antes * 2);
  assert.equal(descargas, 1);
  assert.equal(registro.cerrados, 2);
  atlas.destruir();
  assert.equal(atlas.paginas, null);
  assert.equal(atlas.recomponer, null);
});

test('cargar: imagen que no carga, con la ruta y el error registrado', async t => {
  reiniciar();
  const registrados = t.mock.method(console, 'error', () => {});
  globalThis.fetch = async () => ({ ok: false, status: 404 });
  await assert.rejects(cargarAtlas({ fuentes: [tileset(0, 0, { origen: 'falta.png' })] }),
    e => e.codigo === 'IMAGEN_NO_CARGADA' && e.message.includes('falta.png'));
  await assert.rejects(cargarAtlas({ fuentes: [tileset(64, 64), tileset(0, 0, { origen: new Blob(['roto']) })] }), codigo('IMAGEN_NO_CARGADA'));
  assert.equal(registro.cerrados, registro.decodificados, 'quedaron bitmaps abiertos');
  assert.equal(registrados.mock.callCount(), 2);
});

test('cargar: AbortSignal', async () => {
  const control = new AbortController();
  control.abort();
  await assert.rejects(cargarAtlas({ fuentes: [tileset(64, 64)], senal: control.signal }), { name: 'AbortError' });
});

test('cargar: opciones inválidas', async () => {
  reiniciar();
  const malas = [
    { fuentes: [] },
    { fuentes: [tileset(64, 64), tileset(64, 64, { anchoTile: 16 })] },
    { fuentes: [tileset(16, 16)] },
    { fuentes: [tileset(64, 64, { cantidad: 5 })] },
    { fuentes: [tileset(64, 64)], filtro: 'otro' },
    { fuentes: [tileset(64, 64)], sprites: [{ origen: imagen(8, 8), marcos: [{ x: 0, y: 0, ancho: 9, alto: 8 }] }] },
    { fuentes: [tileset(64, 64)], animaciones: [{ id: 1, cuadros: [{ id: 99, ms: 100 }] }] },
  ];
  for (const opciones of malas) await assert.rejects(cargarAtlas(opciones), codigo('OPCION_INVALIDA'));
  await assert.rejects(cargarAtlas({ fuentes: [tileset(600, 600, { anchoTile: 600, altoTile: 600 })], ladoMaximo: 512 }), codigo('ATLAS_NO_ENTRA'));
  assert.equal(registro.cerrados, registro.decodificados);
});

test('crear: síncrono, calcula opacos y marca los animados', () => {
  const plan = planificarAtlas({ anchoTile: 32, altoTile: 32, cantidad: 4 });
  const pagina = new LienzoFalso(plan.anchoPagina, plan.altoPagina);
  pagina.alfa = 254;
  const base = { plan, paginas: [pagina], cantidad: 4, anchoTile: 32, altoTile: 32 };
  assert.equal(crearAtlas(base).opacos[1], 0);
  const opacos = new Uint8Array(8192);
  opacos[1] = opacos[2] = 1;
  const atlas = crearAtlas({ ...base, opacos, animaciones: [{ id: 1, cuadros: [{ id: 1, ms: 100 }, { id: 3, ms: 100 }] }] });
  assert.deepEqual([atlas.animados[1], atlas.animados[3], atlas.opacos[1], atlas.opacos[2]], [1, 0, 0, 1]);
  assert.equal(opacos[1], 1, 'no debe modificar el arreglo recibido');
  assert.equal(atlas.recomponer, null);
  assert.equal(atlas.cantidadMarcos, 5);
  assert.throws(() => crearAtlas({ ...base, animaciones: [{ id: 5, cuadros: [{ id: 1, ms: 1 }] }] }), codigo('OPCION_INVALIDA'));
  assert.throws(() => crearAtlas({ ...base, paginas: [] }), codigo('OPCION_INVALIDA'));
});
