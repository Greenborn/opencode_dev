import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularVision, crearCampoLuz } from '@greenborn/mapa-tiles/luz';
import { crearAzar } from './ayudas/azar.js';
import { SIN_ASIGNACIONES, bytesPorLlamada } from './ayudas/memoria.js';

const clave = (x, y) => `${x},${y}`;
const libre = () => false;

function ver(tx, ty, radio, bloquea, proyeccion = null) {
  const vistos = new Map();
  calcularVision({ tx, ty, radio, bloquea, proyeccion, visitar(x, y, d2) {
    assert.ok(!vistos.has(clave(x, y)), `tile repetido ${clave(x, y)}`);
    vistos.set(clave(x, y), d2);
  } });
  return vistos;
}

const luzEn = (c, tx, ty) => c.datos[((ty & (c.lado - 1)) * c.lado + (tx & (c.lado - 1))) * 2];
const exploradoEn = (c, tx, ty) => c.datos[((ty & (c.lado - 1)) * c.lado + (tx & (c.lado - 1))) * 2 + 1];

test('simetría: si A ve a B, B ve a A, en 200 mapas al azar', () => {
  const azar = crearAzar(15);
  const lado = 14, radio = 8;
  for (let n = 0; n < 200; n++) {
    const densidad = 0.05 + azar() * 0.4;
    const pared = Array.from({ length: lado * lado }, () => azar() < densidad);
    const origen = { x: -7, y: -3 };   // coordenadas negativas
    const bloquea = (x, y) => {
      const i = x - origen.x, j = y - origen.y;
      return i < 0 || j < 0 || i >= lado || j >= lado || pared[j * lado + i];
    };
    const vistas = new Map();
    for (let j = 0; j < lado; j++) for (let i = 0; i < lado; i++) {
      if (!pared[j * lado + i]) vistas.set(clave(origen.x + i, origen.y + j), ver(origen.x + i, origen.y + j, radio, bloquea));
    }
    for (const [a, vistosA] of vistas) for (const [b, vistosB] of vistas) {
      assert.equal(vistosA.has(b), vistosB.has(a), `mapa ${n}: ${a} y ${b}`);
    }
  }
});

test('sin paredes se ve el círculo completo, sin repetidos', () => {
  for (const radio of [1, 2, 5, 16]) {
    const vistos = ver(3, -4, radio, libre);
    let esperados = 0;
    for (let y = -radio; y <= radio; y++) for (let x = -radio; x <= radio; x++) {
      if (x * x + y * y > radio * radio) continue;
      esperados++;
      assert.equal(vistos.get(clave(3 + x, -4 + y)), x * x + y * y);
    }
    assert.equal(vistos.size, esperados);
  }
});

test('habitación cerrada: se ven el interior y las paredes, nada de afuera', () => {
  const bloquea = (x, y) => Math.max(Math.abs(x), Math.abs(y)) === 4;
  for (const [ox, oy] of [[0, 0], [3, 3], [-3, 1]]) {
    const vistos = ver(ox, oy, 20, bloquea);
    assert.equal(vistos.size, 81);
    for (const k of vistos.keys()) {
      const [x, y] = k.split(',').map(Number);
      assert.ok(Math.max(Math.abs(x), Math.abs(y)) <= 4, `se ve afuera: ${k}`);
    }
  }
});

test('una columna proyecta sombra detrás', () => {
  const vistos = ver(0, 0, 8, (x, y) => x === 2 && y === 0);
  assert.ok(vistos.has('2,0'));
  for (let x = 3; x <= 8; x++) assert.ok(!vistos.has(clave(x, 0)), `detrás de la columna: ${x}`);
});

test('radio 0 ve solo el origen; radios inválidos lanzan', () => {
  assert.deepEqual([...ver(5, 6, 0, libre)], [['5,6', 0]]);
  for (const radio of [-1, 1.5, 256, NaN]) assert.throws(() => ver(0, 0, radio, libre), e => e.codigo === 'OPCION_INVALIDA');
});

test('radio máximo con paredes al azar no desborda la pila', () => {
  const vistos = ver(0, 0, 255, (x, y) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) % 7 === 0);
  assert.ok(vistos.size > 1);
});

// Hexágonos de punta arriba con las filas impares desplazadas (el contrato de 5.4, sin depender de T02).
function hexagonosDePrueba() {
  const w = 28, h = 32, lado = 16, paso = (h + lado) / 2, punta = (h - lado) / 2;
  const cubo = (x, y) => x - (y >> 1);
  return {
    afin: false,
    centroTile(tx, ty, s) { s[0] = tx * w + (ty & 1 ? w / 2 : 0) + w / 2; s[1] = ty * paso + h / 2; },
    mundoATile(x, y, s) {
      let r = Math.floor(y / paso), xs = x - (r & 1 ? w / 2 : 0), c = Math.floor(xs / w);
      if (y - r * paso < punta * Math.abs(1 - 2 * (xs - c * w) / w)) { r--; xs = x - (r & 1 ? w / 2 : 0); c = Math.floor(xs / w); }
      s[0] = c; s[1] = r;
    },
    distancia(ax, ay, bx, by) {
      const q = cubo(bx, by) - cubo(ax, ay), r = by - ay;
      return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    },
  };
}

test('hexagonal: disco completo sin paredes, anillo cerrado y radio 0', () => {
  const p = hexagonosDePrueba();
  for (const [ox, oy] of [[0, 0], [-3, 5]]) {
    for (const radio of [1, 4, 9]) {
      const vistos = ver(ox, oy, radio, libre, p);
      assert.equal(vistos.size, 1 + 3 * radio * (radio + 1));
      for (const [k, d2] of vistos) assert.equal(p.distancia(ox, oy, ...k.split(',').map(Number)) ** 2, d2);
    }
    const encerrado = ver(ox, oy, 9, (x, y) => p.distancia(ox, oy, x, y) === 3, p);
    assert.equal(encerrado.size, 1 + 3 * 3 * 4);
    assert.equal(ver(ox, oy, 0, libre, p).size, 1);
  }
});

test('campo: opciones inválidas', () => {
  for (const opciones of [{ lado: 100 }, { lado: 2048 }, { lado: 1 }, { ambiente: -1 }, { ambiente: 256 }]) {
    assert.throws(() => crearCampoLuz(opciones), e => e.codigo === 'OPCION_INVALIDA', JSON.stringify(opciones));
  }
});

test('campo: sumar toma el máximo, actualiza la exploración e ignora lo de afuera', () => {
  const c = crearCampoLuz({ lado: 16, ambiente: 10 });
  assert.equal(c.datos.length, 16 * 16 * 2);
  assert.equal(luzEn(c, 3, 3), 10);
  c.filaDesde = 16; c.filaHasta = 0;
  c.sumar(-2, 3, 100);
  c.sumar(-2, 3, 60);
  assert.equal(luzEn(c, -2, 3), 100);
  assert.equal(exploradoEn(c, -2, 3), 100);
  assert.deepEqual([c.filaDesde, c.filaHasta], [3, 4]);
  c.sumar(0, 0, 999);
  assert.equal(luzEn(c, 0, 0), 255);
  const version = c.version;
  c.sumar(8, 0, 200);      // la ventana va de -8 a 7
  c.sumar(0, -9, 200);
  c.sumar(0, 0, 5);        // no cambia nada
  assert.equal(c.version, version);
  c.iniciar();
  assert.equal(luzEn(c, -2, 3), 10);
  assert.equal(exploradoEn(c, -2, 3), 100);
  assert.ok(c.version > version);
  const despues = c.version;
  c.iniciar();
  assert.equal(c.version, despues);
});

test('campo: foco con atenuación y sombra', () => {
  const c = crearCampoLuz({ lado: 32 });
  c.agregarFoco(0, 0, 8, 200, (x, y) => x === 3 && y === 0);
  assert.equal(luzEn(c, 0, 0), 200);
  assert.equal(luzEn(c, 0, 4), 150);
  assert.equal(luzEn(c, 3, 0), Math.floor(200 * (1 - 9 / 64)));
  assert.equal(luzEn(c, 5, 0), 0);
  assert.equal(exploradoEn(c, 5, 0), 0);
  c.iniciar();
  c.agregarFoco(1, 1, 0, 80, libre);
  assert.equal(luzEn(c, 1, 1), 80);
  assert.equal(luzEn(c, 2, 1), 0);
});

test('campo: foco hexagonal', () => {
  const p = hexagonosDePrueba();
  const c = crearCampoLuz({ lado: 32, proyeccion: p });
  c.agregarFoco(0, 0, 3, 200, libre);
  let iluminados = 0;
  for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) if (luzEn(c, x, y) > 0) iluminados++;
  assert.equal(iluminados, 19);       // distancia menor que el radio: en el borde la intensidad es 0
});

test('campo: la ventana toroidal no muestra restos, con desplazamientos y saltos', () => {
  const lado = 16, ambiente = 7;
  const c = crearCampoLuz({ lado, ambiente });
  const azar = crearAzar(99);
  const modelo = new Map();   // tile -> [luz, exploración] de lo que sigue dentro de la ventana
  let cx = 0, cy = 0;
  for (let paso = 0; paso < 400; paso++) {
    const salto = paso % 17 === 0 ? 5 * lado : 6;
    cx += Math.round((azar() - 0.5) * 2 * salto);
    cy += Math.round((azar() - 0.5) * 2 * salto);
    c.filaDesde = lado; c.filaHasta = 0;
    const antes = c.datos.slice();
    c.centrar(cx, cy);
    assert.deepEqual([c.x0, c.y0], [cx - 8, cy - 8]);
    for (const k of modelo.keys()) {
      const [x, y] = k.split(',').map(Number);
      if (x < c.x0 || y < c.y0 || x >= c.x0 + lado || y >= c.y0 + lado) modelo.delete(k);
    }
    for (let y = c.y0; y < c.y0 + lado; y++) for (let x = c.x0; x < c.x0 + lado; x++) {
      const [luz, explorado] = modelo.has(clave(x, y)) ? modelo.get(clave(x, y)) : [ambiente, 0];
      assert.equal(luzEn(c, x, y), luz, `paso ${paso}: luz en ${x},${y}`);
      assert.equal(exploradoEn(c, x, y), explorado, `paso ${paso}: exploración en ${x},${y}`);
    }
    for (let i = 0; i < antes.length; i++) {
      if (antes[i] === c.datos[i]) continue;
      const fila = Math.floor(i / (lado * 2));
      assert.ok(fila >= c.filaDesde && fila < c.filaHasta, `paso ${paso}: fila ${fila} sin marcar`);
    }
    for (let n = 0; n < 20; n++) {
      const x = c.x0 + Math.floor(azar() * lado), y = c.y0 + Math.floor(azar() * lado), v = 20 + Math.floor(azar() * 200);
      c.sumar(x, y, v);
      const previo = modelo.has(clave(x, y)) ? modelo.get(clave(x, y)) : [ambiente, 0];
      modelo.set(clave(x, y), [Math.max(previo[0], v), Math.max(previo[1], v)]);
    }
  }
});

test('campo: guardar y restaurar la exploración', () => {
  const c = crearCampoLuz({ lado: 16 });
  c.centrar(100, -40);
  c.sumar(99, -41, 120);
  const guardado = new Uint8Array(256);
  c.leerExploracion(guardado);
  const otro = crearCampoLuz({ lado: 16 });
  otro.centrar(100, -40);
  otro.escribirExploracion(guardado);
  assert.equal(exploradoEn(otro, 99, -41), 120);
  assert.equal(luzEn(otro, 99, -41), 0);
  assert.throws(() => c.leerExploracion(new Uint8Array(10)), e => e.codigo === 'OPCION_INVALIDA');
  assert.throws(() => c.escribirExploracion(new Uint8Array(512)), e => e.codigo === 'OPCION_INVALIDA');
});

test('visión de radio 16 en menos de 0,1 ms y sin asignaciones', () => {
  const bloquea = (x, y) => (x & 7) === 3 && (y & 7) === 3;
  const c = crearCampoLuz({ lado: 64, ambiente: 0 });
  const paso = i => { c.agregarFoco(i & 1, 0, 16, 255, bloquea); };
  for (let i = 0; i < 2000; i++) paso(i);
  let mejor = Infinity;
  for (let r = 0; r < 5; r++) {
    const t0 = performance.now();
    for (let i = 0; i < 500; i++) paso(i);
    mejor = Math.min(mejor, (performance.now() - t0) / 500);
  }
  console.log(`# foco de radio 16: ${(mejor * 1000).toFixed(1)} µs`);
  assert.ok(mejor < 0.1, `${mejor} ms`);
  const bytes = bytesPorLlamada(paso);
  console.log(`# bytes por foco: ${bytes}`);
  assert.ok(bytes < SIN_ASIGNACIONES, `${bytes} bytes`);
});
