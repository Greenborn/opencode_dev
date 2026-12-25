import test from 'node:test';
import assert from 'node:assert/strict';
import { ortogonal, isometrica, hexagonal, isometricaEscalonada } from '@greenborn/mapa-tiles/proyecciones';
import { crearAzar } from './ayudas/azar.js';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

// Vértices de la forma de la celda, relativos a la esquina de su caja, en sentido horario.
const rombo = (w, h) => [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]];
const hexY = (w, h, lado) => { const t = (h - lado) / 2; return [[w / 2, 0], [w, t], [w, h - t], [w / 2, h], [0, h - t], [0, t]]; };
const hexX = (w, h, lado) => { const t = (w - lado) / 2; return [[t, 0], [w - t, 0], [w, h / 2], [w - t, h], [t, h], [0, h / 2]]; };

const CONFIGURACIONES = [
  { id: 'ortogonal', p: ortogonal({ anchoTile: 16, altoTile: 24 }), forma: [[0, 0], [16, 0], [16, 24], [0, 24]], vecinos: 8 },
  { id: 'isométrica', p: isometrica({ anchoTile: 64, altoTile: 32 }), forma: rombo(64, 32), vecinos: 8 },
  { id: 'hexagonal y impar', p: hexagonal({ anchoTile: 28, altoTile: 32, lado: 16 }), forma: hexY(28, 32, 16), vecinos: 6 },
  { id: 'hexagonal y par', p: hexagonal({ anchoTile: 28, altoTile: 32, lado: 16, indice: 'par' }), forma: hexY(28, 32, 16), vecinos: 6 },
  { id: 'hexagonal x impar', p: hexagonal({ anchoTile: 32, altoTile: 28, lado: 16, eje: 'x' }), forma: hexX(32, 28, 16), vecinos: 6 },
  { id: 'hexagonal x par', p: hexagonal({ anchoTile: 32, altoTile: 28, lado: 16, eje: 'x', indice: 'par' }), forma: hexX(32, 28, 16), vecinos: 6 },
  { id: 'escalonada y impar', p: isometricaEscalonada({ anchoTile: 64, altoTile: 32 }), forma: rombo(64, 32), vecinos: 4 },
  { id: 'escalonada y par', p: isometricaEscalonada({ anchoTile: 64, altoTile: 32, indice: 'par' }), forma: rombo(64, 32), vecinos: 4 },
  { id: 'escalonada x impar', p: isometricaEscalonada({ anchoTile: 64, altoTile: 32, eje: 'x' }), forma: rombo(64, 32), vecinos: 4 },
  { id: 'escalonada x par', p: isometricaEscalonada({ anchoTile: 64, altoTile: 32, eje: 'x', indice: 'par' }), forma: rombo(64, 32), vecinos: 4 },
];

const entero = (azar, desde, hasta) => desde + Math.floor(azar() * (hasta - desde + 1));
const clave = (x, y) => `${x},${y}`;

test('150 vistas al azar: no falta ni se repite ningún tile y el orden es el de pintado', async t => {
  for (const { id, p } of CONFIGURACIONES) {
    await t.test(id, () => {
      const azar = crearAzar(7), rango = new Int32Array(4), limites = new Int32Array(4);
      const tile = new Int32Array(2), pos = new Float64Array(2), base = new Float64Array(2), esquina = new Int32Array(2);
      const w = p.anchoTile, h = p.altoTile;
      for (let v = 0; v < 150; v++) {
        const x0 = (azar() - 0.5) * 12 * w, y0 = (azar() - 0.5) * 12 * h;
        const x1 = x0 + 1 + azar() * 6 * w, y1 = y0 + 1 + azar() * 6 * h;
        const bx = -entero(azar, 0, w), by = -entero(azar, 0, 2 * h), bw = w + entero(azar, 0, w), bh = h + entero(azar, 0, 2 * h);
        p.rangoVisible(x0, y0, x1, y1, bx, by, bw, bh, rango);
        const [ox, oy, columnas, filas] = rango;
        p.limitesDeRango(rango, limites);
        p.tileDeInstancia(ox, oy, 0, 0, esquina);
        p.tileAMundo(esquina[0], esquina[1], base);
        const vistos = new Set();
        let anterior = -Infinity, minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let f = 0; f < filas; f++) {
          for (let c = 0; c < columnas; c++) {
            p.tileDeInstancia(ox, oy, c, f, tile);
            const k = clave(tile[0], tile[1]);
            assert.ok(!vistos.has(k), `repetido ${k}`);
            vistos.add(k);
            p.tileAMundo(tile[0], tile[1], pos);
            assert.equal(pos[0] - base[0], c * p.A + (f & 1) * p.B, `x de la instancia ${c},${f}`);
            assert.equal(pos[1] - base[1], f * p.C, `y de la instancia ${c},${f}`);
            assert.ok(pos[1] >= anterior, 'y decreció en el orden de instancias');
            anterior = pos[1];
            minX = Math.min(minX, tile[0]); maxX = Math.max(maxX, tile[0]);
            minY = Math.min(minY, tile[1]); maxY = Math.max(maxY, tile[1]);
          }
        }
        assert.deepEqual([...limites], [minX, minY, maxX, maxY], 'limitesDeRango');
        // Fuerza bruta sobre una ventana mucho mayor que el rango.
        for (let ty = limites[1] - 6; ty <= limites[3] + 6; ty++) {
          for (let tx = limites[0] - 6; tx <= limites[2] + 6; tx++) {
            p.tileAMundo(tx, ty, pos);
            const ix = pos[0] + bx, iy = pos[1] + by;
            if (ix < x1 && ix + bw > x0 && iy < y1 && iy + bh > y0) assert.ok(vistos.has(clave(tx, ty)), `falta ${tx},${ty}`);
          }
        }
      }
    });
  }
});

test('un rectángulo vacío o invertido nunca da cantidades negativas', () => {
  const rango = new Int32Array(4), limites = new Int32Array(4);
  for (const { p } of CONFIGURACIONES) {
    for (const [x0, y0, x1, y1] of [[0, 0, 0, 0], [500, 500, -500, -500]]) {
      p.rangoVisible(x0, y0, x1, y1, 0, 0, p.anchoTile, p.altoTile, rango);
      assert.ok(rango[2] >= 0 && rango[3] >= 0);
      p.limitesDeRango(rango, limites);
      if (rango[2] * rango[3] === 0) assert.ok(limites[2] < limites[0] && limites[3] < limites[1]);
    }
  }
});

test('mundoATile: centros de 2.000 tiles y 20.000 puntos dentro de la forma', async t => {
  for (const { id, p, forma } of CONFIGURACIONES) {
    await t.test(id, () => {
      const azar = crearAzar(11), centro = new Float64Array(2), pos = new Float64Array(2), tile = new Int32Array(2);
      for (let i = 0; i < 2000; i++) {
        const tx = entero(azar, -5000, 5000), ty = entero(azar, -5000, 5000);
        p.centroTile(tx, ty, centro);
        p.mundoATile(centro[0], centro[1], tile);
        assert.deepEqual([tile[0], tile[1]], [tx, ty]);
      }
      for (let i = 0; i < 20000; i++) {
        const x = (azar() - 0.5) * 40 * p.anchoTile, y = (azar() - 0.5) * 40 * p.altoTile;
        p.mundoATile(x, y, tile);
        p.tileAMundo(tile[0], tile[1], pos);
        for (let k = 0; k < forma.length; k++) {
          const [ax, ay] = forma[k], [bx, by] = forma[(k + 1) % forma.length];
          const cruz = (bx - ax) * (y - pos[1] - ay) - (by - ay) * (x - pos[0] - ax);
          assert.ok(cruz >= -1e-6, `el punto ${x},${y} no está en la forma de ${tile[0]},${tile[1]}`);
        }
      }
    });
  }
});

test('vecinos simétricos y distancia igual a una búsqueda en anchura hasta radio 6', async t => {
  for (const { id, p, vecinos } of CONFIGURACIONES) {
    await t.test(id, () => {
      const salida = new Int32Array(16), vuelta = new Int32Array(16);
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [-3, -5], [-4, 7]]) {
        const vistos = new Map([[clave(ox, oy), 0]]);
        let frontera = [[ox, oy]];
        for (let d = 1; d <= 6; d++) {
          const siguiente = [];
          for (const [tx, ty] of frontera) {
            assert.equal(p.vecinos(tx, ty, salida), vecinos);
            for (let i = 0; i < vecinos; i++) {
              const vx = salida[2 * i], vy = salida[2 * i + 1];
              p.vecinos(vx, vy, vuelta);
              let simetrico = false;
              for (let j = 0; j < vecinos; j++) simetrico ||= vuelta[2 * j] === tx && vuelta[2 * j + 1] === ty;
              assert.ok(simetrico, `vecinos no simétricos: ${tx},${ty} y ${vx},${vy}`);
              if (!vistos.has(clave(vx, vy))) { vistos.set(clave(vx, vy), d); siguiente.push([vx, vy]); }
            }
          }
          frontera = siguiente;
        }
        assert.equal(p.distancia(ox, oy, ox, oy), 0);
        for (let ty = oy - 14; ty <= oy + 14; ty++) {
          for (let tx = ox - 14; tx <= ox + 14; tx++) {
            const esperada = vistos.get(clave(tx, ty)), obtenida = p.distancia(ox, oy, tx, ty);
            if (esperada === undefined) assert.ok(obtenida > 6, `${tx},${ty} desde ${ox},${oy}: ${obtenida}`);
            else assert.equal(obtenida, esperada, `${tx},${ty} desde ${ox},${oy}`);
          }
        }
      }
    });
  }
});

test('los vecinos salen en orden N, NE, E, SE, S, SO, O, NO', () => {
  const salida = new Int32Array(16), a = new Float64Array(2), b = new Float64Array(2);
  for (const { id, p } of CONFIGURACIONES) {
    for (const [tx, ty] of [[0, 0], [1, 1], [-3, 2]]) {
      const n = p.vecinos(tx, ty, salida);
      p.centroTile(tx, ty, a);
      let anterior = -1;
      for (let i = 0; i < n; i++) {
        p.centroTile(salida[2 * i], salida[2 * i + 1], b);
        const rumbo = (Math.atan2(b[0] - a[0], a[1] - b[1]) + 2 * Math.PI) % (2 * Math.PI);   // 0 = norte, horario
        assert.ok(rumbo > anterior, `${id}: orden de vecinos`);
        anterior = rumbo;
      }
    }
  }
});

test('cajaDeChunk es la unión de las cajas de sus 1.024 tiles', () => {
  const caja = new Float64Array(4), pos = new Float64Array(2);
  for (const { id, p } of CONFIGURACIONES) {
    for (const [cx, cy] of [[0, 0], [2, -3], [-1, 1]]) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < 1024; i++) {
        p.tileAMundo(cx * 32 + (i & 31), cy * 32 + (i >> 5), pos);
        x0 = Math.min(x0, pos[0]); y0 = Math.min(y0, pos[1]);
        x1 = Math.max(x1, pos[0] + p.anchoTile); y1 = Math.max(y1, pos[1] + p.altoTile);
      }
      p.cajaDeChunk(cx, cy, caja);
      assert.deepEqual([...caja], [x0, y0, x1, y1], id);
    }
  }
});

test('campos del contrato: recorrido, A, B, C, afinidad, matriz, topología y nombre', () => {
  const resumen = CONFIGURACIONES.map(({ p }) => [p.nombre, p.recorrido, p.A, p.B, p.C, p.topologia]);
  assert.deepEqual(resumen, [
    ['ortogonal', 0, 16, 0, 24, 'recta8'],
    ['isometrica', 1, 64, 32, 16, 'recta8'],
    ['hexagonal', 0, 28, 14, 24, 'hexY-impar'],
    ['hexagonal', 0, 28, 14, 24, 'hexY-par'],
    ['hexagonal', 2, 48, 24, 14, 'hexX-impar'],
    ['hexagonal', 2, 48, 24, 14, 'hexX-par'],
    ['isometricaEscalonada', 0, 64, 32, 16, 'escY-impar'],
    ['isometricaEscalonada', 0, 64, 32, 16, 'escY-par'],
    ['isometricaEscalonada', 2, 64, 32, 16, 'escX-impar'],
    ['isometricaEscalonada', 2, 64, 32, 16, 'escX-par'],
  ]);
  const centro = new Float64Array(2);
  for (const { p } of CONFIGURACIONES) {
    assert.equal(p.afin, p.matrizInversa !== null);
    if (!p.afin) continue;
    const m = p.matrizInversa;
    p.centroTile(-7, 12, centro);
    assert.equal(Math.floor(m[0] * centro[0] + m[1] * centro[1]), -7);
    assert.equal(Math.floor(m[2] * centro[0] + m[3] * centro[1]), 12);
  }
});

test('opciones inválidas lanzan OPCION_INVALIDA con el valor recibido', () => {
  const invalidas = [
    () => ortogonal({ anchoTile: 0, altoTile: 16 }),
    () => ortogonal({ anchoTile: 16 }),
    () => isometrica({ anchoTile: 64, altoTile: -1 }),
    () => isometrica({ anchoTile: Infinity, altoTile: 32 }),
    () => hexagonal({ anchoTile: 28, altoTile: 32 }),
    () => hexagonal({ anchoTile: 28, altoTile: 32, lado: 32 }),
    () => hexagonal({ anchoTile: 32, altoTile: 28, lado: 32, eje: 'x' }),
    () => hexagonal({ anchoTile: 28, altoTile: 32, lado: -1 }),
    () => hexagonal({ anchoTile: 28, altoTile: 32, lado: 16, eje: 'z' }),
    () => hexagonal({ anchoTile: 28, altoTile: 32, lado: 16, indice: 'odd' }),
    () => isometricaEscalonada({ anchoTile: NaN, altoTile: 32 }),
  ];
  for (const crear of invalidas) assert.throws(crear, e => e.codigo === 'OPCION_INVALIDA');
  assert.throws(() => ortogonal({ anchoTile: -4, altoTile: 16 }), /-4/);
});

test('el camino caliente no asigna memoria', () => {
  const rango = new Int32Array(4), tile = new Int32Array(2), vecinos = new Int32Array(16), caja = new Float64Array(4);
  for (const { id, p } of CONFIGURACIONES) {
    const bytes = bytesPorLlamada(i => {
      p.rangoVisible(i, i, i + 640, i + 360, 0, 0, p.anchoTile, p.altoTile, rango);
      p.limitesDeRango(rango, rango);
      p.mundoATile(i, -i, tile);
      p.tileDeInstancia(i, i, 3, 5, tile);
      p.tileAMundo(i, -i, caja);
      p.cajaDeChunk(i & 31, i & 15, caja);
      p.vecinos(i, -i, vecinos);
      p.distancia(0, 0, i, -i);
    });
    assert.ok(bytes < SIN_ASIGNACIONES, `${id}: ${bytes} B por llamada`);
  }
});
