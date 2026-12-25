import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPAS_MAXIMAS, CELDAS_CHUNK, CHUNK_ANIMADO, CHUNK_OPACO, VOLTEO_H, crearMapa,
} from '@greenborn/mapa-tiles';
import { crearAlmacen } from '../src/nucleo/almacen.js';
import { crearAzar } from './ayudas/azar.js';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

// El mapa solo guarda la proyección: alcanza con un objeto cualquiera.
const proyeccion = { nombre: 'ortogonal' };
const nuevoMapa = (opciones = {}, capas = 1) => {
  const mapa = crearMapa({ proyeccion, ...opciones });
  for (let c = 0; c < capas; c++) mapa.agregarCapa({ nombre: `capa${c}` });
  return mapa;
};
const codigo = esperado => e => e.codigo === esperado;

// Ids 1 a 3 opacos; 2 y 4 animados.
const opacos = new Uint8Array(8192);
const animados = new Uint8Array(8192);
opacos[1] = opacos[2] = opacos[3] = 1;
animados[2] = animados[4] = 1;

/** Comprueba llenas y banderas de todos los chunks contra un recálculo completo. */
function comprobarChunks(mapa) {
  const a = mapa.almacen;
  let vivos = 0;
  for (let i = 0; i < a.version.length; i++) {
    if (a.version[i] === 0) continue;
    vivos++;
    assert.equal(mapa.indiceChunk(a.capa[i], a.cx[i], a.cy[i]), i);
    const desde = a.desplazamiento(i);
    const celdas = a.paginas[i >> 6].slice(desde, desde + CELDAS_CHUNK);
    const llenas = celdas.filter(c => c !== 0).length;
    assert.ok(llenas > 0, 'un chunk vacío debe liberarse');
    assert.equal(a.llenas[i], llenas);
    assert.equal((a.banderas[i] & CHUNK_OPACO) !== 0, llenas === 1024 && celdas.every(c => opacos[c & 0x1fff] === 1));
    // El bit de animado solo se apaga en fijarChunk: puede sobrar, no faltar.
    if (celdas.some(c => animados[c & 0x1fff] === 1)) assert.ok(a.banderas[i] & CHUNK_ANIMADO);
  }
  assert.equal(a.cantidad, vivos);
}

test('20.000 operaciones al azar contra un Map de referencia', () => {
  const azar = crearAzar(1234);
  const entero = (desde, hasta) => desde + Math.floor(azar() * (hasta - desde));
  const mapa = nuevoMapa({ chunksIniciales: 1 }, 3);
  mapa.usarBanderas(opacos, animados);
  const ref = new Map();
  const clave = (c, x, y) => `${c},${x},${y}`;
  const leer = (c, x, y) => ref.get(clave(c, x, y)) ?? 0;
  const escribir = (c, x, y, v) => {
    if (leer(c, x, y) === v) return false;
    if (v === 0) ref.delete(clave(c, x, y)); else ref.set(clave(c, x, y), v);
    return true;
  };
  const valor = () => (azar() < 0.3 ? 0 : entero(1, 6) | (azar() < 0.1 ? VOLTEO_H : 0));
  let creados = 0, borrados = 0;
  for (let op = 0; op < 20000; op++) {
    const c = entero(0, 3), x = entero(-100, 100), y = entero(-100, 100), antes = mapa.almacen.cantidad;
    const tipo = azar();
    if (tipo < 0.55) {
      const v = valor();
      assert.equal(mapa.fijarCelda(c, x, y, v), escribir(c, x, y, v));
    } else if (tipo < 0.7) {
      assert.equal(mapa.obtenerCelda(c, x, y), leer(c, x, y));
    } else if (tipo < 0.8) {
      // Rellenar con 0 en zonas grandes produce borrados de chunks.
      const w = entero(0, 70), h = entero(0, 70), v = azar() < 0.6 ? 0 : entero(1, 4);
      let cambiadas = 0;
      for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) if (escribir(c, x + k, y + j, v)) cambiadas++;
      assert.equal(mapa.rellenar(c, x, y, w, h, v), cambiadas);
    } else if (tipo < 0.88) {
      const w = entero(0, 40), h = entero(0, 40);
      const origen = Uint16Array.from({ length: w * h + 3 }, valor);
      let cambiadas = 0;
      for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) if (escribir(c, x + k, y + j, origen[3 + j * w + k])) cambiadas++;
      assert.equal(mapa.escribirRect(c, x, y, w, h, origen, 3), cambiadas);
    } else if (tipo < 0.93) {
      const w = entero(0, 50), h = entero(0, 50);
      const destino = new Uint16Array(w * h + 2).fill(9999);
      mapa.leerRect(c, x, y, w, h, destino, 2);
      assert.equal(destino[0], 9999);
      for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) assert.equal(destino[2 + j * w + k], leer(c, x + k, y + j));
    } else if (tipo < 0.97) {
      const cx = x >> 5, cy = y >> 5;
      const lleno = azar() < 0.5;
      const datos = Uint16Array.from({ length: 1024 }, () => (lleno ? entero(1, 4) : valor()));
      mapa.fijarChunk(c, cx, cy, datos);
      for (let j = 0; j < 1024; j++) escribir(c, cx * 32 + (j & 31), cy * 32 + (j >> 5), datos[j]);
    } else {
      const cx = x >> 5, cy = y >> 5;
      const habia = mapa.indiceChunk(c, cx, cy) >= 0;
      assert.equal(mapa.quitarChunk(c, cx, cy), habia);
      for (let j = 0; j < 1024; j++) escribir(c, cx * 32 + (j & 31), cy * 32 + (j >> 5), 0);
    }
    if (mapa.almacen.cantidad > antes) creados++;
    if (mapa.almacen.cantidad < antes) borrados++;
    if (op % 500 === 0) comprobarChunks(mapa);
  }
  comprobarChunks(mapa);
  assert.ok(creados > 100 && borrados > 100, `creados ${creados}, borrados ${borrados}`);
  for (const [k, v] of ref) {
    const [c, x, y] = k.split(',').map(Number);
    assert.equal(mapa.obtenerCelda(c, x, y), v);
  }
});

test('almacén: 5.000 chunks, altas y bajas con colisiones de hash', () => {
  const azar = crearAzar(7);
  const a = crearAlmacen({ chunksIniciales: 1 });
  const ref = new Map();
  const agregar = () => {
    const capa = Math.floor(azar() * 16), cx = Math.floor(azar() * 80) - 40, cy = Math.floor(azar() * 80) - 40;
    const k = `${capa},${cx},${cy}`;
    if (ref.has(k)) return;
    const i = a.crear(capa, cx, cy);
    a.version[i] = 1;
    ref.set(k, i);
  };
  const comprobar = () => {
    assert.equal(a.cantidad, ref.size);
    for (const [k, i] of ref) assert.equal(a.buscar(...k.split(',').map(Number)), i);
  };
  while (ref.size < 5000) agregar();
  comprobar();
  for (let ronda = 0; ronda < 4; ronda++) {
    for (const [k, i] of ref) {
      if (azar() < 0.5) continue;
      a.liberar(i);
      ref.delete(k);
      assert.equal(a.buscar(...k.split(',').map(Number)), -1);
    }
    comprobar();
    while (ref.size < 5000) agregar();
    comprobar();
  }
  assert.ok(a.version.length < 16384, 'los índices libres se reutilizan');
});

test('almacén: las páginas no se mueven y crear entrega el chunk en cero', () => {
  const a = crearAlmacen({ chunksIniciales: 1 });
  const primero = a.crear(0, 0, 0);
  const pagina = a.paginas[0];
  pagina[a.desplazamiento(primero)] = 5;
  for (let i = 1; i < 200; i++) a.crear(0, i, 0);
  assert.equal(a.paginas[0], pagina);
  assert.equal(a.paginas.length, 4);
  assert.equal(a.desplazamiento(65), 1024);
  a.liberar(primero);
  const otro = a.crear(1, -3, -4);
  assert.equal(otro, primero);
  assert.equal(pagina[a.desplazamiento(otro)], 0);
  assert.ok(a.bytes > 4 * 131072);
});

test('coordenadas negativas y rectángulo que cruza el (0, 0)', () => {
  const mapa = nuevoMapa();
  assert.equal(mapa.rellenar(0, -2, -2, 4, 4, 5), 16);
  assert.equal(mapa.almacen.cantidad, 4);
  assert.equal(mapa.obtenerCelda(0, -1, -1), 5);
  assert.equal(mapa.obtenerCelda(0, -3, -1), 0);
  const destino = new Uint16Array(36);
  mapa.leerRect(0, -3, -3, 6, 6, destino);
  assert.equal(destino.reduce((s, v) => s + v, 0), 80);
  assert.equal(destino[0], 0);
  assert.equal(destino[7], 5);
});

test('ancho o alto 0 y escrituras de ceros no crean nada', () => {
  const mapa = nuevoMapa();
  const version = mapa.version;
  assert.equal(mapa.rellenar(0, 0, 0, 0, 10, 1), 0);
  assert.equal(mapa.rellenar(0, 0, 0, 10, 0, 1), 0);
  assert.equal(mapa.rellenar(0, 0, 0, 100, 100, 0), 0);
  assert.equal(mapa.escribirRect(0, 0, 0, 40, 40, new Uint16Array(1600)), 0);
  assert.equal(mapa.fijarCelda(0, 3, 3, 0), false);
  mapa.leerRect(0, 0, 0, 0, 0, new Uint16Array(0));
  mapa.fijarChunk(0, 0, 0, new Uint16Array(1024));
  assert.equal(mapa.almacen.cantidad, 0);
  assert.equal(mapa.version, version);
});

test('los límites que cortan un chunk recortan toda escritura', () => {
  const mapa = nuevoMapa({ limites: { x: -5, y: -5, ancho: 45, alto: 10 } });
  assert.equal(mapa.fijarCelda(0, -6, 0, 1), false);
  assert.equal(mapa.fijarCelda(0, 40, 0, 1), false);
  assert.equal(mapa.fijarCelda(0, 39, 4, 1), true);
  assert.equal(mapa.rellenar(0, -100, -100, 200, 200, 2), 450);
  assert.equal(mapa.obtenerCelda(0, -6, 0), 0);
  mapa.fijarChunk(0, 1, 0, new Uint16Array(1024).fill(3));
  const destino = new Uint16Array(1024);
  mapa.leerRect(0, 32, 0, 32, 32, destino);
  assert.equal(destino.filter(v => v === 3).length, 8 * 5);
  mapa.fijarChunk(0, 10, 10, new Uint16Array(1024).fill(3));
  assert.equal(mapa.indiceChunk(0, 10, 10), -1);
  const sobrante = mapa.escribirRect(0, -10, -10, 100, 100, new Uint16Array(10000).fill(4));
  assert.equal(sobrante, 450);
});

test('version cambia solo si cambió la celda, una vez por chunk tocado', () => {
  const mapa = nuevoMapa();
  mapa.fijarCelda(0, 0, 0, 1);
  const i = mapa.indiceChunk(0, 0, 0);
  const v = mapa.version;
  assert.equal(mapa.almacen.version[i], v);
  assert.equal(mapa.fijarCelda(0, 0, 0, 1), false);
  assert.equal(mapa.version, v);
  assert.equal(mapa.rellenar(0, 0, 0, 1, 1, 1), 0);
  assert.equal(mapa.version, v);
  mapa.rellenar(0, 0, 0, 64, 32, 2);
  assert.equal(mapa.version, v + 2);
  const datos = new Uint16Array(1024).fill(2);
  mapa.fijarChunk(0, 0, 0, datos);
  assert.equal(mapa.version, v + 2);
  mapa.version++;   // lo hace quien cambia campos de una capa
  mapa.fijarCelda(0, 0, 0, 3);
  assert.equal(mapa.almacen.version[i], v + 4);
});

test('fijarChunk copia, recalcula banderas y todo en cero quita el chunk', () => {
  const mapa = nuevoMapa();
  mapa.usarBanderas(opacos, animados);
  const datos = new Uint16Array(1024).fill(2);
  mapa.fijarChunk(0, -1, -1, datos);
  const i = mapa.indiceChunk(0, -1, -1);
  assert.equal(mapa.almacen.banderas[i], CHUNK_OPACO | CHUNK_ANIMADO);
  datos.fill(1);
  assert.equal(mapa.obtenerCelda(0, -1, -1), 2);
  mapa.fijarChunk(0, -1, -1, datos);
  assert.equal(mapa.almacen.banderas[i], CHUNK_OPACO);
  mapa.fijarChunk(0, -1, -1, new Uint16Array(1024));
  assert.equal(mapa.indiceChunk(0, -1, -1), -1);
});

test('usarBanderas recalcula los chunks existentes y admite null', () => {
  const mapa = nuevoMapa();
  mapa.rellenar(0, 0, 0, 32, 32, 2 | VOLTEO_H);
  const i = mapa.indiceChunk(0, 0, 0);
  assert.equal(mapa.almacen.banderas[i], 0);
  mapa.usarBanderas(opacos, animados);
  assert.equal(mapa.almacen.banderas[i], CHUNK_OPACO | CHUNK_ANIMADO);
  mapa.fijarCelda(0, 5, 5, 4);
  assert.equal(mapa.almacen.banderas[i], CHUNK_ANIMADO);
  mapa.fijarCelda(0, 5, 5, 1);
  assert.equal(mapa.almacen.banderas[i], CHUNK_OPACO | CHUNK_ANIMADO);
  mapa.usarBanderas(null, null);
  assert.equal(mapa.almacen.banderas[i], 0);
  assert.throws(() => mapa.usarBanderas(new Uint8Array(10), null), codigo('OPCION_INVALIDA'));
});

test('capas: valores por defecto, búsqueda y tope', () => {
  const mapa = nuevoMapa({}, 0);
  const capa = mapa.agregarCapa({ nombre: 'suelo' });
  assert.deepEqual(capa, {
    indice: 0, nombre: 'suelo', orden: 0, visible: true, opacidad: 1, tinte: 0xffffff, parallaxX: 1, parallaxY: 1,
    desplazamientoX: 0, desplazamientoY: 0, opaca: false, ordenada: false, atlas: null,
  });
  assert.equal(mapa.capa('suelo'), capa);
  assert.throws(() => mapa.capa('nada'), codigo('CAPA_DESCONOCIDA'));
  assert.throws(() => mapa.agregarCapa({ nombre: 'suelo' }), codigo('OPCION_INVALIDA'));
  assert.throws(() => mapa.agregarCapa({ nombre: 'x', opacidad: 2 }), codigo('OPCION_INVALIDA'));
  assert.throws(() => mapa.agregarCapa({}), codigo('OPCION_INVALIDA'));
  for (let c = 1; c < CAPAS_MAXIMAS; c++) assert.equal(mapa.agregarCapa({ nombre: `c${c}` }).orden, c);
  assert.throws(() => mapa.agregarCapa({ nombre: 'de más' }), codigo('CAPAS_AGOTADAS'));
});

test('argumentos inválidos lanzan el código acordado', () => {
  assert.throws(() => crearMapa({}), codigo('OPCION_INVALIDA'));
  assert.throws(() => crearMapa({ proyeccion, limites: { x: 0, y: 0, ancho: 0, alto: 1 } }), codigo('OPCION_INVALIDA'));
  assert.throws(() => crearMapa({ proyeccion, chunksIniciales: 0 }), codigo('OPCION_INVALIDA'));
  const mapa = nuevoMapa();
  assert.throws(() => mapa.fijarChunk(0, 0, 0, new Uint16Array(1023)), codigo('CHUNK_INVALIDO'));
  assert.throws(() => mapa.fijarChunk(0, 0, 0, null), codigo('CHUNK_INVALIDO'));
  assert.throws(() => mapa.fijarChunk(0, 0.5, 0, new Uint16Array(1024)), codigo('CHUNK_INVALIDO'));
  assert.throws(() => mapa.fijarCelda(1, 0, 0, 1), codigo('CAPA_DESCONOCIDA'));
  assert.throws(() => mapa.rellenar(256, 0, 0, 1, 1, 1), codigo('CAPA_DESCONOCIDA'));
  assert.throws(() => mapa.rellenar(0, 0, 0, -1, 1, 1), codigo('OPCION_INVALIDA'));
  assert.throws(() => mapa.leerRect(0, 0, 0, 2, 2, new Uint16Array(3)), codigo('OPCION_INVALIDA'));
  assert.throws(() => mapa.escribirRect(0, 0, 0, 2, 2, new Uint16Array(4), 1), codigo('OPCION_INVALIDA'));
  assert.equal(mapa.almacen.cantidad, 0);
});

test('obtenerCelda y fijarCelda no asignan memoria', () => {
  const mapa = nuevoMapa();
  mapa.usarBanderas(opacos, animados);
  mapa.rellenar(0, -64, -64, 128, 128, 1);
  let suma = 0;
  const leer = i => { suma ^= mapa.obtenerCelda(0, ((i * 7) & 127) - 64, ((i * 13) & 127) - 64); };
  assert.ok(bytesPorLlamada(leer) < SIN_ASIGNACIONES);
  const fijar = i => { mapa.fijarCelda(0, ((i * 7) & 127) - 64, ((i * 13) & 127) - 64, 1 + (i % 4)); };
  assert.ok(bytesPorLlamada(fijar) < SIN_ASIGNACIONES);
  assert.ok(suma >= 0);
});
