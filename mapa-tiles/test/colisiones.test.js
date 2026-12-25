import test from 'node:test';
import assert from 'node:assert/strict';
import { crearMapa, VOLTEO_H } from '@greenborn/mapa-tiles';
import { ortogonal, isometrica, hexagonal } from '@greenborn/mapa-tiles/proyecciones';
import { FORMA, crearColisionador, crearFormas, crearResultado } from '@greenborn/mapa-tiles/colisiones';
import { crearAzar } from './ayudas/azar.js';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

const S = 1, U = 2, SUBE = 3, BAJA_MEDIA_1 = 4, BAJA_MEDIA_2 = 5, SUBE_1 = 6, SUBE_2 = 7, MONEDA = 8, LLAVE = 9;

/** Mapa ortogonal de tiles 16 x 16 con una capa de colisión. */
function crear({ proyeccion = ortogonal({ anchoTile: 16, altoTile: 16 }), capas = 1 } = {}) {
  const mapa = crearMapa({ proyeccion }), indices = [];
  for (let c = 0; c < capas; c++) indices.push(mapa.agregarCapa({ nombre: `c${c}` }).indice);
  const formas = crearFormas();
  formas.fijar(S, FORMA.SOLIDA);
  formas.fijar(U, FORMA.UN_SENTIDO);
  formas.fijar(SUBE, FORMA.PENDIENTE, 0, 255);
  formas.fijar(BAJA_MEDIA_1, FORMA.PENDIENTE, 255, 128);
  formas.fijar(BAJA_MEDIA_2, FORMA.PENDIENTE, 127, 0);
  formas.fijar(SUBE_1, FORMA.PENDIENTE, 0, 127);
  formas.fijar(SUBE_2, FORMA.PENDIENTE, 128, 255);
  formas.fijar(MONEDA, FORMA.SENSOR, 255, 255, 0);
  formas.fijar(LLAVE, FORMA.SENSOR, 255, 255, 3);
  const col = crearColisionador({ mapa, capas: indices, formas });
  const poner = (tx, ty, celda, capa = 0) => mapa.fijarCelda(capa, tx, ty, celda);
  const llenar = (x, y, ancho, alto, celda = S) => mapa.rellenar(0, x, y, ancho, alto, celda);
  return { mapa, formas, col, poner, llenar, res: crearResultado() };
}

/** Personaje con gravedad que camina `pasos` cuadros; `vigilar` recibe el estado de cada uno. */
function caminar(col, res, { x, y, ancho = 12, alto = 18, dx, pasos, gravedad = 3, opciones = 2 }, vigilar) {
  for (let i = 0; i < pasos; i++) {
    col.moverCaja(x, y, ancho, alto, dx, gravedad, res, res.enSuelo || i === 0 ? opciones : 0);
    x = res.x;
    y = res.y;
    vigilar(i, x, y);
  }
  return { x, y };
}

// Va primero: se mide como en el benchmark, antes de que los demás tests llenen de mapas distintos la información de tipos
// del JIT (con eso deja de integrar llamadas y aparecen unos pocos bytes que no son del colisionador).
const VUELTAS = { vueltas: 20000 };
test('moverCaja, solapa y lanzarRayo no asignan memoria', () => {
  const { col, res } = terreno(false);
  // Argumentos enteros o constantes: un decimal calculado acá se encajonaría y contaría como asignación propia.
  assert.ok(bytesPorLlamada(i => col.moverCaja(-400 + (i % 600), -40 - (i % 3), 12, 18, 2.5, 6, res, 2), VUELTAS) < SIN_ASIGNACIONES, 'bajando');
  assert.ok(bytesPorLlamada(i => col.moverCaja(-400 + (i % 600), -18, 12, 18, -2.5, -6, res), VUELTAS) < SIN_ASIGNACIONES, 'subiendo');
  assert.ok(bytesPorLlamada(i => col.solapa(-400 + (i % 600), -40, 12, 18), VUELTAS) < SIN_ASIGNACIONES, 'solapa');
  assert.ok(bytesPorLlamada(i => col.lanzarRayo(-400 + (i % 600), -100, -200, 20, res), VUELTAS) < SIN_ASIGNACIONES, 'lanzarRayo');
});

test('formas: valores por defecto y validación', () => {
  const f = crearFormas();
  f.fijar(5, FORMA.PENDIENTE);
  assert.deepEqual([f.tipo[5], f.izquierda[5], f.derecha[5], f.categoria[5]], [3, 255, 255, 0]);
  for (const args of [[0, 1], [8192, 1], [1, 5], [1, 3, 256], [1, 3, 0, -1], [1, 4, 0, 0, 31], [1.5, 1]]) {
    assert.throws(() => f.fijar(...args), { codigo: 'OPCION_INVALIDA' }, String(args));
  }
});

test('crearColisionador valida sus argumentos', () => {
  const { mapa, formas } = crear();
  assert.throws(() => crearColisionador({ mapa, capas: [], formas }), { codigo: 'OPCION_INVALIDA' });
  assert.throws(() => crearColisionador({ mapa, capas: [3], formas }), { codigo: 'CAPA_DESCONOCIDA' });
  assert.throws(() => crearColisionador({ mapa, capas: [0] }), { codigo: 'OPCION_INVALIDA' });
});

test('formaEn toma la forma más restrictiva entre capas; celdaLibre', () => {
  const { col, poner } = crear({ capas: 2 });
  assert.equal(col.formaEn(0, 0), FORMA.VACIA);
  assert.equal(col.celdaLibre(0, 0), true);
  poner(0, 0, MONEDA);
  assert.equal(col.formaEn(0, 0), FORMA.SENSOR);
  assert.equal(col.celdaLibre(0, 0), true);
  poner(0, 0, U, 1);
  assert.equal(col.formaEn(0, 0), FORMA.UN_SENTIDO);
  assert.equal(col.celdaLibre(0, 0), false);
  poner(0, 0, SUBE);
  assert.equal(col.formaEn(0, 0), FORMA.PENDIENTE);
  poner(0, 0, S, 1);
  assert.equal(col.formaEn(0, 0), FORMA.SOLIDA);
});

test('solapa: apoyada en el borde no solapa; coordenadas negativas', () => {
  const { col, poner } = crear();
  poner(-2, -2, S);   // de -32 a -16
  assert.equal(col.solapa(-16, -32, 10, 10), false);
  assert.equal(col.solapa(-48, -32, 16, 16), false);
  assert.equal(col.solapa(-32, -48, 16, 16), false);
  assert.equal(col.solapa(-16.01, -32, 10, 10), true);
  assert.equal(col.solapa(-100, -100, 200, 200), true);
});

test('caída a 10.000 px por cuadro no atraviesa; choques en los cuatro sentidos', () => {
  const { col, poner, res } = crear();
  poner(0, 100, S);
  col.moverCaja(2, 0, 12, 18, 0, 10000, res);
  assert.deepEqual([res.y, res.choqueY, res.enSuelo], [1582, 1, true]);
  col.moverCaja(2, 20000, 12, 18, 0, -30000, res);
  assert.deepEqual([res.y, res.choqueY, res.enSuelo], [1616, -1, false]);
  col.moverCaja(-5000, 1600, 12, 10, 10000, 0, res);
  assert.deepEqual([res.x, res.choqueX], [-12, 1]);
  col.moverCaja(5000, 1600, 12, 10, -10000, 0, res);
  assert.deepEqual([res.x, res.choqueX], [16, -1]);
});

test('apoyada quieta: enSuelo sin choque', () => {
  const { col, llenar, res } = crear();
  llenar(-10, 2, 20, 1);
  col.moverCaja(-5, 14, 12, 18, 0, 0, res);
  assert.deepEqual([res.y, res.enSuelo, res.choqueY], [14, true, 0]);
  col.moverCaja(-5, 10, 12, 18, 0, 0, res);
  assert.deepEqual([res.y, res.enSuelo], [10, false]);
});

test('hileras de tiles, también negativas, sin trabas en las uniones', () => {
  const { col, llenar, res } = crear();
  llenar(-40, 0, 80, 2);
  for (const dx of [0.7, -1.3, 5, 16]) {
    let x = dx > 0 ? -500 : 500;
    for (let i = 0; i < 60; i++) {
      col.moverCaja(x, -18, 12, 18, dx, 0.5, res);
      assert.equal(res.choqueX, 0, `dx ${dx} paso ${i}`);
      assert.equal(res.y, -18);
      assert.equal(res.enSuelo, true);
      x = res.x;
    }
  }
});

/**
 * Terreno: piso bajo, rampa de subida, meseta y rampa de bajada, con relleno sólido debajo.
 * Todo desplazado a coordenadas negativas.
 */
function terreno(suave) {
  const t = crear();
  const ox = -20, base = 0;
  t.llenar(ox - 10, base, 80, 3);
  const altura = 3, anchoRampa = suave ? altura * 2 : altura;
  let c = ox + 5;
  for (let n = 0; n < altura; n++) {
    const fila = base - 1 - n;
    for (const celda of suave ? [SUBE_1, SUBE_2] : [SUBE]) {
      t.poner(c, fila, celda);
      t.llenar(c, fila + 1, 1, base - fila - 1);
      c++;
    }
  }
  t.llenar(c, base - altura, 4, altura);
  c += 4;
  for (let n = 0; n < altura; n++) {
    const fila = base - altura + n;
    for (const celda of suave ? [BAJA_MEDIA_1, BAJA_MEDIA_2] : [SUBE | VOLTEO_H]) {
      t.poner(c, fila, celda);
      t.llenar(c, fila + 1, 1, base - fila - 1);
      c++;
    }
  }
  return { ...t, desde: (ox - 3) * 16, hasta: (ox + 5 + anchoRampa * 2 + 4 + 4) * 16, meseta: (base - altura) * 16 };
}

for (const suave of [false, true]) {
  for (const sentido of [1, -1]) {
    test(`pendientes de ${suave ? '22,5' : '45'} grados hacia ${sentido > 0 ? 'la derecha' : 'la izquierda'}: enSuelo en todo el recorrido`, () => {
      const { col, res, desde, hasta, meseta } = terreno(suave);
      for (const dx of [0.3, 1, 2.5, 4, 7]) {
        res.enSuelo = false;
        let minimo = 0, anterior = -18;
        const pasos = Math.ceil((hasta - desde) / dx);
        const fin = caminar(col, res, { x: sentido > 0 ? desde : hasta, y: -18, dx: dx * sentido, pasos }, (i, x, y) => {
          assert.equal(res.enSuelo, true, `dx ${dx} paso ${i} en x ${x}, y ${y}`);
          assert.equal(res.choqueX, 0, `trabado: dx ${dx} paso ${i} en x ${x}`);
          assert.ok(Math.abs(y - anterior) <= dx + 1.1, `salto de ${anterior} a ${y} con dx ${dx} en x ${x}`);
          anterior = y;
          if (y < minimo) minimo = y;
        });
        assert.equal(minimo, meseta - 18, `dx ${dx}: llegó a la meseta`);
        assert.equal(fin.y, -18, `dx ${dx}: volvió al piso`);
      }
    });
  }
}

test('pendiente: altura en el centro del pie, volteo H y caída desde arriba', () => {
  const { col, poner, res } = crear();
  poner(0, 0, SUBE);
  col.moverCaja(-2, -100, 12, 18, 0, 500, res);   // centro en x = 4: piso en y = 12
  assert.ok(Math.abs(res.y + 18 - 12) < 1e-9);
  assert.deepEqual([res.enSuelo, res.enPendiente, res.choqueY], [true, true, 1]);
  poner(0, 0, SUBE | VOLTEO_H);
  col.moverCaja(-2, -100, 12, 18, 0, 500, res);
  assert.ok(Math.abs(res.y + 18 - 4) < 1e-9);
});

test('saltando rampa arriba no se hunde en la pendiente', () => {
  const { col, llenar, poner, res } = crear();
  llenar(-5, 0, 20, 1);
  for (let n = 0; n < 4; n++) poner(n, -1 - n, SUBE);
  col.moverCaja(2, -26, 12, 18, 6, -1, res);      // pie en -8, sobre la rampa en x = 8
  assert.ok(Math.abs(res.y + 18 + 14) < 1e-9, `y ${res.y}`);
  assert.equal(res.enSuelo, true);
});

test('pegado al bajar: con la opción 2 sigue la pendiente, sin ella queda en el aire', () => {
  const { col, poner, llenar, res } = crear();
  llenar(-5, 1, 5, 1);
  poner(0, 1, SUBE | VOLTEO_H);
  col.moverCaja(-7, -2, 12, 18, 4, 0, res, 0);
  assert.equal(res.enSuelo, false);
  col.moverCaja(-7, -2, 12, 18, 4, 0, res, 2);
  assert.equal(res.enSuelo, true);
  assert.ok(Math.abs(res.y + 18 - 19) < 1e-9);
});

test('plataforma de un sentido: desde abajo, arriba, de costado y bajando', () => {
  const { col, llenar, res } = crear();
  llenar(0, 0, 4, 1, U);
  llenar(0, 5, 4, 1);
  col.moverCaja(10, 20, 12, 18, 0, -40, res);
  assert.deepEqual([res.y, res.choqueY], [-20, 0]);
  col.moverCaja(10, -100, 12, 18, 0, 200, res);
  assert.deepEqual([res.y, res.choqueY, res.enSuelo], [-18, 1, true]);
  col.moverCaja(-30, -8, 12, 18, 60, 0, res);
  assert.deepEqual([res.x, res.choqueX], [30, 0]);
  col.moverCaja(10, -10, 12, 18, 0, 4, res);      // el pie ya estaba por debajo del borde
  assert.deepEqual([res.y, res.enSuelo], [-6, false]);
  col.moverCaja(10, -18, 12, 18, 0, 200, res, 1);
  assert.deepEqual([res.y, res.enSuelo], [62, true]);
});

test('sensores: no frenan y suman su categoría, también al pasar rápido', () => {
  const { col, poner, res } = crear({ capas: 2 });
  poner(5, 0, MONEDA);
  poner(8, 0, LLAVE, 1);
  col.moverCaja(0, 0, 12, 12, 400, 0, res);
  assert.deepEqual([res.x, res.choqueX, res.sensores], [400, 0, 1 | 8]);
  col.moverCaja(80, -500, 12, 12, 0, 1000, res);
  assert.equal(res.sensores, 1);
  col.moverCaja(0, 0, 12, 12, 2, 0, res);
  assert.equal(res.sensores, 0);
});

test('10.000 movimientos al azar nunca terminan solapados con un sólido', () => {
  const { col, poner, res } = crear();
  const azar = crearAzar(9);
  for (let ty = -30; ty < 30; ty++) for (let tx = -30; tx < 30; tx++) if (azar() < 0.2) poner(tx, ty, S);
  let x = 0, y = 0, hechos = 0;
  const ancho = 13.3, alto = 21.7;
  while (col.solapa(x, y, ancho, alto)) x += 16;
  while (hechos < 10000) {
    const grande = azar() < 0.05 ? 20 : 1;
    const dx = azar() < 0.1 ? 0 : (azar() - 0.5) * 40 * grande, dy = azar() < 0.1 ? 0 : (azar() - 0.5) * 40 * grande;
    col.moverCaja(x, y, ancho, alto, dx, dy, res, (azar() * 4) | 0);
    assert.equal(col.solapa(res.x, res.y, ancho, alto), false, `mov ${hechos}: (${x}, ${y}) + (${dx}, ${dy}) -> (${res.x}, ${res.y})`);
    x = res.x;
    y = res.y;
    hechos++;
  }
});

test('lanzarRayo ortogonal: normales, distancia 0 dentro de un sólido y sin impacto', () => {
  const { col, poner, res } = crear();
  poner(3, 0, S);
  poner(-4, -4, S);
  assert.equal(col.lanzarRayo(0, 8, 100, 8, res), true);
  assert.deepEqual([res.tx, res.ty, res.distancia, res.x, res.normalX, res.normalY], [3, 0, 48, 48, -1, 0]);
  assert.equal(col.lanzarRayo(100, 8, 0, 8, res), true);
  assert.deepEqual([res.distancia, res.normalX], [36, 1]);
  assert.equal(col.lanzarRayo(56, -100, 56, 100, res), true);
  assert.deepEqual([res.distancia, res.normalX, res.normalY], [100, 0, -1]);
  assert.equal(col.lanzarRayo(-56, -20, -56, -100, res), true);
  assert.deepEqual([res.tx, res.ty, res.distancia, res.normalY], [-4, -4, 28, 1]);
  assert.equal(col.lanzarRayo(50, 2, 90, 2, res), true);
  assert.deepEqual([res.distancia, res.normalX, res.normalY], [0, 0, 0]);
  assert.equal(col.lanzarRayo(0, 40, 100, 40, res), false);
  assert.deepEqual([res.impacto, res.distancia, res.x, res.y], [false, 100, 100, 40]);
});

test('lanzarRayo coincide con un muestreo fino', () => {
  const { col, poner, res } = crear();
  const azar = crearAzar(4);
  for (let ty = -10; ty < 10; ty++) for (let tx = -10; tx < 10; tx++) if (azar() < 0.1) poner(tx, ty, S);
  for (let n = 0; n < 500; n++) {
    const x0 = (azar() - 0.5) * 300, y0 = (azar() - 0.5) * 300, x1 = (azar() - 0.5) * 300, y1 = (azar() - 0.5) * 300;
    const largo = Math.hypot(x1 - x0, y1 - y0);
    let esperado = largo;
    for (let d = 0; d <= largo; d += 0.05) {
      if (col.formaEn(Math.floor((x0 + (x1 - x0) * d / largo) / 16), Math.floor((y0 + (y1 - y0) * d / largo) / 16)) === FORMA.SOLIDA) { esperado = d; break; }
    }
    col.lanzarRayo(x0, y0, x1, y1, res);
    // El muestreo puede saltarse un recorte de esquina; el DDA nunca da un impacto posterior.
    assert.ok(res.distancia <= esperado + 1e-6, `rayo ${n}: ${res.distancia} > ${esperado}`);
    if (res.impacto) assert.equal(col.formaEn(res.tx, res.ty), FORMA.SOLIDA);
  }
});

test('isométrica y hexagonal: celdaLibre y lanzarRayo; moverCaja y solapa lanzan', () => {
  for (const proyeccion of [isometrica({ anchoTile: 32, altoTile: 16 }), hexagonal({ anchoTile: 28, altoTile: 32, lado: 16 })]) {
    const { col, poner, res } = crear({ proyeccion });
    poner(3, 2, S);
    assert.equal(col.celdaLibre(3, 2), false);
    assert.equal(col.celdaLibre(2, 2), true);
    const a = new Float64Array(2), b = new Float64Array(2), t = new Int32Array(2);
    proyeccion.centroTile(-2, 2, a);
    proyeccion.centroTile(3, 2, b);
    assert.equal(col.lanzarRayo(a[0], a[1], b[0], b[1], res), true);
    assert.deepEqual([res.tx, res.ty, res.normalX, res.normalY], [3, 2, 0, 0]);
    proyeccion.mundoATile(res.x, res.y, t);
    assert.deepEqual([...t], [3, 2]);
    assert.ok(res.distancia > 0 && res.distancia < Math.hypot(b[0] - a[0], b[1] - a[1]));
    assert.equal(col.lanzarRayo(b[0], b[1], a[0], a[1], res), true);
    assert.equal(res.distancia, 0);
    assert.equal(col.lanzarRayo(a[0], a[1], a[0], a[1] - 200, res), false);
    assert.throws(() => col.moverCaja(0, 0, 1, 1, 0, 0, res), { codigo: 'OPCION_INVALIDA' });
    assert.throws(() => col.solapa(0, 0, 1, 1), { codigo: 'OPCION_INVALIDA' });
  }
});
