import test from 'node:test';
import assert from 'node:assert/strict';
import { crearMapa } from '@greenborn/mapa-tiles';
import { hexagonal, isometricaEscalonada, ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import {
  BLOB_47, aplicarAutotile, mascaraVecinos, reglasAristas16, reglasBlob47, reglasEsquinas16, reglasHex64,
} from '@greenborn/mapa-tiles/autotile';
import { crearAzar } from './ayudas/azar.js';
import { SIN_ASIGNACIONES, bytesPorLlamada } from './ayudas/memoria.js';

const RECTOS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const nuevo = ({ proyeccion = ortogonal({ anchoTile: 16, altoTile: 16 }), limites = null } = {}) => {
  const mapa = crearMapa({ proyeccion, limites });
  const origen = mapa.agregarCapa({ nombre: 'terreno' }).indice;
  const destino = mapa.agregarCapa({ nombre: 'suelo' }).indice;
  return { mapa, origen, destino };
};
const sembrar = (mapa, capa, semilla, x, y, ancho, alto) => {
  const azar = crearAzar(semilla);
  for (let ty = y; ty < y + alto; ty++) for (let tx = x; tx < x + ancho; tx++) if (azar() < 0.6) mapa.fijarCelda(capa, tx, ty, 1);
};
const leer = (mapa, capa, x, y, ancho, alto) => {
  const datos = new Uint16Array(ancho * alto);
  mapa.leerRect(capa, x, y, ancho, alto, datos);
  return datos;
};

/** Coloca el tile (0, 0) y los vecinos que indica `mascara`, aplica sobre esa celda y devuelve el resultado. */
function probarMascara(desplazamientos, mascara, reglas, opciones) {
  const { mapa, origen, destino } = nuevo(opciones);
  mapa.fijarCelda(origen, 0, 0, 1);
  desplazamientos.forEach(([dx, dy], k) => { if (mascara & (1 << k)) mapa.fijarCelda(origen, dx, dy, 1); });
  aplicarAutotile({ mapa, origen, destino, reglas, x: 0, y: 0, ancho: 1, alto: 1 });
  return { mapa, origen, destino, id: mapa.obtenerCelda(destino, 0, 0) };
}

const reducir = m => {
  const lado = k => (m >> k) & 1;
  let r = m;
  for (const [esquina, a, b] of [[1, 0, 2], [3, 2, 4], [5, 4, 6], [7, 6, 0]]) if (!(lado(a) && lado(b))) r &= ~(1 << esquina);
  return r;
};

test('blob 47: las 256 máscaras contra un cálculo directo', () => {
  const reglas = reglasBlob47({ terreno: 1, primerId: 100 });
  const esTerreno = c => (c & 0x1fff) === 1;
  for (let m = 0; m < 256; m++) {
    const esperado = 100 + BLOB_47.indexOf(reducir(m));
    assert.equal(reglas.tabla[m], esperado, `tabla ${m}`);
    const { mapa, origen, id } = probarMascara(RECTOS, m, reglas);
    assert.equal(mascaraVecinos(mapa, origen, 0, 0, esTerreno, 8), m);
    assert.equal(id, esperado, `máscara ${m}`);
  }
});

test('aristas 16: bits N 1, E 2, S 4, O 8', () => {
  const reglas = reglasAristas16({ terreno: 1, primerId: 200 });
  const lados = [RECTOS[0], RECTOS[2], RECTOS[4], RECTOS[6]];
  for (let m = 0; m < 16; m++) {
    const { mapa, origen, id } = probarMascara(lados, m, reglas);
    assert.equal(mascaraVecinos(mapa, origen, 0, 0, c => c === 1, 4), m);
    assert.equal(id, 200 + m);
  }
});

test('esquinas 16: cada tile mira las 4 celdas de su esquina; 15 imágenes', () => {
  const reglas = reglasEsquinas16({ terreno: 1, primerId: 300 });
  const celdas = [[-1, -1], [0, -1], [0, 0], [-1, 0]];
  for (let m = 0; m < 16; m++) {
    const { mapa, origen, destino } = nuevo();
    celdas.forEach(([x, y], k) => { if (m & (1 << k)) mapa.fijarCelda(origen, x, y, 1); });
    aplicarAutotile({ mapa, origen, destino, reglas, x: -1, y: -1, ancho: 2, alto: 2 });
    assert.equal(mapa.obtenerCelda(destino, 0, 0), m === 0 ? 0 : 299 + m, `máscara ${m}`);
  }
});

test('hexagonal y escalonada: las 64 máscaras en las cuatro topologías', () => {
  const reglas = reglasHex64({ terreno: 1, primerId: 400 });
  for (const eje of ['x', 'y']) {
    for (const indice of ['par', 'impar']) {
      const proyeccion = hexagonal({ anchoTile: 32, altoTile: 32, lado: 16, eje, indice });
      assert.equal(proyeccion.topologia, `hex${eje.toUpperCase()}-${indice}`);
      // Las dos paridades de tx y ty: los desplazamientos cambian.
      for (const [tx, ty] of [[0, 0], [1, 0], [0, 1], [-3, -5]]) {
        const vecinos = new Int32Array(16);
        assert.equal(proyeccion.vecinos(tx, ty, vecinos), 6);
        for (let m = 0; m < 64; m++) {
          const { mapa, origen, destino } = nuevo({ proyeccion });
          mapa.fijarCelda(origen, tx, ty, 1);
          for (let k = 0; k < 6; k++) if (m & (1 << k)) mapa.fijarCelda(origen, vecinos[2 * k], vecinos[2 * k + 1], 1);
          aplicarAutotile({ mapa, origen, destino, reglas, x: tx, y: ty, ancho: 1, alto: 1 });
          assert.equal(mapa.obtenerCelda(destino, tx, ty), 400 + m, `${eje} ${indice} (${tx}, ${ty}) ${m}`);
          assert.equal(mascaraVecinos(mapa, origen, tx, ty, c => c === 1, 6), m);
        }
      }
    }
  }
});

test('aplicar por zonas da lo mismo que aplicar todo el mapa', () => {
  const casos = [
    [reglasBlob47({ terreno: 1, primerId: 10 })],
    [reglasAristas16({ terreno: 1, primerId: 10 })],
    [reglasEsquinas16({ terreno: 1, primerId: 10 })],
    [reglasHex64({ terreno: 1, primerId: 10 }), hexagonal({ anchoTile: 32, altoTile: 32, lado: 16 })],
  ];
  for (const [reglas, proyeccion] of casos) {
    for (const limites of [null, { x: -40, y: -40, ancho: 80, alto: 80 }]) {
      const entero = nuevo({ proyeccion, limites }), partes = nuevo({ proyeccion, limites });
      for (const m of [entero, partes]) sembrar(m.mapa, m.origen, 7, -40, -40, 80, 80);
      aplicarAutotile({ ...entero, reglas, x: -41, y: -41, ancho: 82, alto: 82 });
      for (let y = -41; y < 41; y += 13) {
        for (let x = -41; x < 41; x += 11) aplicarAutotile({ ...partes, reglas, x, y, ancho: Math.min(11, 41 - x), alto: Math.min(13, 41 - y) });
      }
      const a = leer(entero.mapa, entero.destino, -44, -44, 88, 88);
      assert.ok(a.some(v => v !== 0));
      assert.deepEqual(leer(partes.mapa, partes.destino, -44, -44, 88, 88), a);

      // Editar el terreno y recalcular solo la zona tocada equivale a recalcular todo.
      for (const m of [entero, partes]) m.mapa.rellenar(m.origen, -3, 5, 4, 3, 0);
      aplicarAutotile({ ...partes, reglas, x: -3, y: 5, ancho: 4, alto: 3 });
      aplicarAutotile({ ...entero, reglas, x: -41, y: -41, ancho: 82, alto: 82 });
      assert.deepEqual(leer(partes.mapa, partes.destino, -44, -44, 88, 88), leer(entero.mapa, entero.destino, -44, -44, 88, 88));
    }
  }
});

test('fuera de los límites cuenta como el mismo terreno', () => {
  const { mapa, origen, destino } = nuevo({ limites: { x: 0, y: 0, ancho: 3, alto: 3 } });
  mapa.rellenar(origen, 0, 0, 3, 3, 1);
  const reglas = reglasBlob47({ terreno: 1, primerId: 1 });
  assert.equal(aplicarAutotile({ mapa, origen, destino, reglas, x: 0, y: 0, ancho: 3, alto: 3 }), 9);
  assert.deepEqual([...leer(mapa, destino, 0, 0, 3, 3)], new Array(9).fill(47));
  assert.equal(mascaraVecinos(mapa, origen, 0, 0, () => false, 8), 1 | 2 | 32 | 64 | 128);
});

test('esquinas: lo de fuera de los límites no dibuja un marco en un mapa vacío', () => {
  const { mapa, origen, destino } = nuevo({ limites: { x: 0, y: 0, ancho: 4, alto: 4 } });
  const reglas = reglasEsquinas16({ terreno: 1, primerId: 1 });
  assert.equal(aplicarAutotile({ mapa, origen, destino, reglas, x: 0, y: 0, ancho: 4, alto: 4 }), 0);
  mapa.fijarCelda(origen, 0, 0, 1);
  aplicarAutotile({ mapa, origen, destino, reglas, x: 0, y: 0, ancho: 1, alto: 1 });
  assert.equal(mapa.obtenerCelda(destino, 0, 0), 15);
});

test('solo borra los ids propios: dos terrenos comparten el destino', () => {
  const { mapa, origen, destino } = nuevo();
  mapa.fijarCelda(origen, 0, 0, 1);
  mapa.fijarCelda(origen, 1, 0, 2);
  mapa.fijarCelda(destino, 0, 1, 900);   // decoración puesta a mano
  const uno = reglasAristas16({ terreno: 1, primerId: 10 }), dos = reglasAristas16({ terreno: 2, primerId: 50 });
  const zona = { mapa, origen, destino, x: 0, y: 0, ancho: 2, alto: 1 };
  aplicarAutotile({ ...zona, reglas: uno });
  aplicarAutotile({ ...zona, reglas: dos });
  assert.deepEqual([mapa.obtenerCelda(destino, 0, 0), mapa.obtenerCelda(destino, 1, 0), mapa.obtenerCelda(destino, 0, 1)], [10, 50, 900]);
  mapa.fijarCelda(origen, 0, 0, 0);
  assert.equal(aplicarAutotile({ ...zona, reglas: uno }), 1);
  assert.deepEqual([mapa.obtenerCelda(destino, 0, 0), mapa.obtenerCelda(destino, 1, 0), mapa.obtenerCelda(destino, 0, 1)], [0, 50, 900]);
});

test('variantes: estables al repintar, respetan los pesos y alcanzan a las máscaras reducidas', () => {
  const reglas = reglasBlob47({ terreno: 1, primerId: 1, variantes: { 47: [{ id: 47, peso: 3 }, { id: 60, peso: 1 }] } });
  const { mapa, origen, destino } = nuevo();
  mapa.rellenar(origen, -50, -50, 100, 100, 1);
  const zona = { mapa, origen, destino, reglas, x: -40, y: -40, ancho: 80, alto: 80 };
  aplicarAutotile(zona);
  const antes = leer(mapa, destino, -40, -40, 80, 80);
  const raras = antes.filter(v => v === 60).length / antes.length;
  assert.ok(raras > 0.2 && raras < 0.3, `proporción ${raras}`);
  assert.ok(antes.every(v => v === 47 || v === 60));
  assert.equal(aplicarAutotile(zona), 0);
  aplicarAutotile({ ...zona, x: -7, y: 3, ancho: 5, alto: 5 });
  assert.deepEqual(leer(mapa, destino, -40, -40, 80, 80), antes);
  // Las variantes también cuentan como ids propios al borrar.
  mapa.rellenar(origen, -50, -50, 100, 100, 0);
  aplicarAutotile(zona);
  assert.ok(leer(mapa, destino, -40, -40, 80, 80).every(v => v === 0));
});

test('ids explícitos y opciones inválidas', () => {
  const ids = Array.from({ length: 16 }, (_, k) => 500 - k);
  assert.deepEqual([...reglasAristas16({ terreno: 1, ids }).tabla], ids);
  const invalida = { codigo: 'OPCION_INVALIDA' };
  assert.throws(() => reglasBlob47({ terreno: 1 }), invalida);
  assert.throws(() => reglasBlob47({ terreno: 0, primerId: 1 }), invalida);
  assert.throws(() => reglasBlob47({ terreno: 1, primerId: 8190 }), invalida);
  assert.throws(() => reglasBlob47({ terreno: 1, ids }), invalida);
  assert.throws(() => reglasAristas16({ terreno: 1, primerId: 1, ids }), invalida);
  assert.throws(() => reglasAristas16({ terreno: 1, primerId: 1, variantes: { 99: [{ id: 1, peso: 1 }] } }), invalida);
  assert.throws(() => reglasAristas16({ terreno: 1, primerId: 1, variantes: { 1: [{ id: 1, peso: 0 }] } }), invalida);
  const { mapa, origen, destino } = nuevo();
  const reglas = reglasAristas16({ terreno: 1, primerId: 1 });
  const zona = { mapa, origen, destino, reglas, x: 0, y: 0, ancho: 1, alto: 1 };
  assert.throws(() => aplicarAutotile({ ...zona, ancho: -1 }), invalida);
  assert.throws(() => aplicarAutotile({ ...zona, destino: origen }), invalida);
  assert.throws(() => aplicarAutotile({ ...zona, origen: 9 }), { codigo: 'CAPA_DESCONOCIDA' });
  assert.throws(() => aplicarAutotile({ ...zona, reglas: reglasHex64({ terreno: 1, primerId: 1 }) }), invalida);
  const escalonado = nuevo({ proyeccion: isometricaEscalonada({ anchoTile: 32, altoTile: 16 }) });
  assert.throws(() => aplicarAutotile({ ...zona, ...escalonado }), invalida);
  assert.throws(() => mascaraVecinos(mapa, origen, 0, 0, () => true, 5), invalida);
  assert.throws(() => mascaraVecinos(mapa, origen, 0, 0, () => true, 6), invalida);
  assert.equal(aplicarAutotile({ ...zona, ancho: 0 }), 0);
});

test('aplicar un pincel no asigna memoria', () => {
  const { mapa, origen, destino } = nuevo();
  const reglas = reglasBlob47({ terreno: 1, primerId: 1 });
  mapa.rellenar(origen, 0, 0, 64, 64, 1);
  const opciones = { mapa, origen, destino, reglas, x: 0, y: 0, ancho: 3, alto: 3 };
  aplicarAutotile({ ...opciones, ancho: 64, alto: 64 });
  const bytes = bytesPorLlamada(i => {
    opciones.x = 4 + (i * 5) % 50;
    opciones.y = 4 + (i * 3) % 50;
    mapa.rellenar(origen, opciones.x, opciones.y, 3, 3, i & 1);
    aplicarAutotile(opciones);
  });
  assert.ok(bytes < SIN_ASIGNACIONES, `${bytes} bytes por llamada`);
});
