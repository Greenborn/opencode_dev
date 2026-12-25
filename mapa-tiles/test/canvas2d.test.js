import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCamara, crearMapa, empaquetarCelda, VOLTEO_D, VOLTEO_H } from '@greenborn/mapa-tiles';
import { crearAnimador } from '@greenborn/mapa-tiles/animaciones';
import { crearAtlas, planificarAtlas } from '@greenborn/mapa-tiles/atlas';
import { crearRenderizadorCanvas2D } from '@greenborn/mapa-tiles/canvas2d';
import { isometrica, ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { bytesPorLlamada } from './ayudas/memoria.js';

/** Contexto 2D falso: registra drawImage (con la transformación y la opacidad vigentes) y setTransform. */
function contextoFalso() {
  const ctx = {
    dibujos: [], transformaciones: [], globalAlpha: 1, imageSmoothingEnabled: true, fillStyle: '', actual: [1, 0, 0, 1, 0, 0],
    drawImage(...args) { ctx.dibujos.push({ args, transformacion: ctx.actual, alfa: ctx.globalAlpha }); },
    setTransform(...m) { ctx.actual = m; ctx.transformaciones.push(m); },
    clearRect() {}, fillRect() {}, save() {}, restore() {},
  };
  return ctx;
}

class LienzoFalso {
  static creados = [];
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.ctx = contextoFalso();
    LienzoFalso.creados.push(this);
  }
  getContext(_, opciones) {
    this.opciones = opciones;
    return this.ctx;
  }
}
globalThis.OffscreenCanvas = LienzoFalso;

const PAGINA = { pagina: 0 };

function atlasFalso({ anchoTile = 16, altoTile = 16, animaciones = [], paginas = [PAGINA], recomponer = null } = {}) {
  const plan = planificarAtlas({ anchoTile, altoTile, cantidad: 4 });
  return crearAtlas({ plan, paginas, cantidad: 4, anchoTile, altoTile, animaciones, recomponer, opacos: new Uint8Array(8192) });
}

/** Mapa de 64 x 64 (4 chunks) lleno con el tile 1 y una vista de 320 x 240 centrada en el medio. */
function escena({ capas = 1, proyeccion = ortogonal({ anchoTile: 16, altoTile: 16 }), atlas = atlasFalso(), lado = 64, ...opciones } = {}) {
  const mapa = crearMapa({ proyeccion });
  for (let c = 0; c < capas; c++) {
    mapa.agregarCapa({ nombre: `capa ${c}` });
    mapa.rellenar(c, 0, 0, lado, lado, 1);
  }
  const camara = crearCamara({ x: 512, y: 512 });
  camara.fijarMedidas(320, 240, 1);
  LienzoFalso.creados = [];
  const lienzo = new LienzoFalso(320, 240);
  const r = crearRenderizadorCanvas2D({ lienzo, mapa, camara, atlas, ...opciones });
  const ctx = lienzo.ctx;
  const cuadro = (ahora = 0) => {
    ctx.dibujos.length = 0;
    return r.dibujar(ahora);
  };
  return { mapa, camara, lienzo, r, ctx, cuadro, atlas, chunks: () => LienzoFalso.creados.slice(1) };
}

// Va primero: una aplicación real usa una sola configuración. Después de las demás pruebas, el motor deja de integrar
// las llamadas (proyecciones y contextos variados) y la medición sube a unos 640 bytes por números en caja.
test('en régimen, un cuadro casi no asigna memoria', t => {
  const { camara, r, ctx } = escena({ capas: 4 });
  r.cargarChunksVisibles();
  // Sin registro: los parámetros rest del falso asignarían memoria por su cuenta.
  ctx.drawImage = () => {};
  ctx.setTransform = () => {};
  const bytes = bytesPorLlamada(i => { camara.irA(512 + (i & 15), 512); r.dibujar(i); }, { vueltas: 20000 });
  t.diagnostic(`${bytes.toFixed(1)} bytes por cuadro`);
  assert.ok(bytes <= 32, `${bytes} bytes por cuadro`);
});

test('pinta hasta repintadosPorCuadro lienzos y después cada cuadro son solo copias', () => {
  const { r, ctx, lienzo, cuadro, chunks } = escena();
  assert.deepEqual(lienzo.opciones, { alpha: false });
  assert.equal(cuadro(), true);
  assert.equal(r.metricas.subidas, 2);
  assert.equal(ctx.dibujos.length, 2);
  assert.equal(cuadro(), false);
  assert.equal(r.metricas.subidas, 2);
  assert.equal(ctx.dibujos.length, 4);
  assert.equal(cuadro(), false);
  assert.equal(r.metricas.subidas, 0);
  assert.equal(r.metricas.dibujos, 4);
  assert.equal(r.metricas.instancias, 0);
  assert.equal(r.metricas.ranurasUsadas, 4);
  assert.equal(r.metricas.bytesGpu, 4 * 512 * 512 * 4);
  assert.equal(ctx.imageSmoothingEnabled, false);
  assert.equal(ctx.transformaciones.length, 3, 'sin volteos, solo la transformación identidad de cada cuadro');
  assert.equal(chunks().length, 4);
  assert.equal(chunks()[0].ctx.dibujos.length, 1024);
});

test('mover la cámara no repinta y los chunks vecinos comparten el borde', () => {
  const { camara, r, ctx, cuadro } = escena();
  r.cargarChunksVisibles();
  camara.zoomEn(1, 0, 0);
  camara.irA(515.3, 509.7);
  assert.equal(cuadro(), false);
  assert.equal(r.metricas.subidas, 0);
  assert.equal(r.metricas.dibujos, 4);
  const [a, b] = ctx.dibujos.map(d => d.args);
  assert.equal(a[5] + 512, b[5], 'el segundo lienzo empieza donde termina la parte de celdas del primero');
  assert.ok(Number.isInteger(a[5]) && Number.isInteger(a[6]));
});

test('cargarChunksVisibles pinta sin tope', () => {
  const { r } = escena({ capas: 3 });
  assert.equal(r.cargarChunksVisibles(), 0);
  assert.equal(r.metricas.ranurasUsadas, 12);
});

test('editar un tile repinta un solo lienzo', () => {
  const { mapa, r, cuadro } = escena();
  r.cargarChunksVisibles();
  mapa.fijarCelda(0, 3, 3, 2);
  assert.equal(cuadro(), false);
  assert.equal(r.metricas.subidas, 1);
  assert.equal(r.metricas.dibujos, 4 + 1024);
  cuadro();
  assert.equal(r.metricas.subidas, 0);
});

test('al cambiar el zoom estira el lienzo anterior hasta repintarlo', () => {
  const { camara, r, ctx, cuadro, chunks } = escena();
  r.cargarChunksVisibles();
  camara.zoomEn(1.5, 160, 120);
  assert.equal(cuadro(), true);
  assert.equal(r.metricas.subidas, 2);
  assert.equal(ctx.dibujos.length, 4, 'ningún chunk desaparece');
  assert.equal(cuadro(), false);
  assert.deepEqual(chunks().map(l => l.width), [1024, 1024, 1024, 1024]);
});

test('LRU: reutiliza el lienzo menos usado y nunca pasa de lienzosMaximos', () => {
  const { camara, r, cuadro, chunks } = escena({ lienzosMaximos: 4, lado: 256, repintadosPorCuadro: 8 });
  cuadro();
  camara.irA(512 + 1024, 512);
  cuadro();
  assert.equal(r.metricas.subidas, 4);
  camara.irA(512, 512);
  cuadro();
  assert.equal(r.metricas.subidas, 4);
  assert.equal(chunks().length, 4);
});

test('LRU: con lugar, volver a una zona no repinta', () => {
  const { camara, r, cuadro } = escena({ lienzosMaximos: 12, lado: 256, repintadosPorCuadro: 8 });
  cuadro();
  camara.irA(512 + 1024, 512);
  cuadro();
  camara.irA(512, 512);
  cuadro();
  assert.equal(r.metricas.subidas, 0);
});

test('con más chunks a la vista que lienzos, el resto se dibuja directo', () => {
  const { r, cuadro } = escena({ lienzosMaximos: 1, repintadosPorCuadro: 4 });
  assert.equal(cuadro(), false);
  assert.equal(r.metricas.ranurasUsadas, 1);
  assert.equal(r.metricas.dibujos, 1024 + 1 + 3 * 1024);
});

test('los tiles animados van aparte, encima del lienzo, y cambian sin repintar', () => {
  const atlas = atlasFalso({ animaciones: [{ id: 2, cuadros: [{ id: 2, ms: 100 }, { id: 3, ms: 100 }] }] });
  const animador = crearAnimador({ atlas });
  const { mapa, r, ctx, cuadro, chunks } = escena({ atlas, animador });
  mapa.fijarCelda(0, 0, 0, 2);
  r.cargarChunksVisibles();
  assert.equal(chunks()[0].ctx.dibujos.length, 1023);
  cuadro(0);
  assert.equal(ctx.dibujos.length, 5);
  assert.equal(ctx.dibujos[1].args[1], 16, 'columna del tile 2 en el atlas');
  cuadro(150);
  assert.equal(r.metricas.subidas, 0);
  assert.equal(ctx.dibujos[1].args[1], 0, 'el tile 3 está en la segunda fila');
  assert.equal(ctx.dibujos[1].args[2], 16);
});

test('volteos: setTransform solo en las celdas volteadas, primero la diagonal', () => {
  const { mapa, r, chunks } = escena();
  mapa.fijarCelda(0, 1, 0, empaquetarCelda(1, VOLTEO_D | VOLTEO_H));
  r.cargarChunksVisibles();
  const destino = chunks()[0].ctx;
  assert.deepEqual(destino.transformaciones, [[0, 1, -1, 0, 32, 0], [1, 0, 0, 1, 0, 0]]);
  assert.deepEqual(destino.dibujos[1].args.slice(5), [0, 0, 16, 16]);
});

test('isométrica: tile por tile, en orden de arriba hacia abajo y sin lienzos', () => {
  const { r, ctx, camara, cuadro, chunks } = escena({ proyeccion: isometrica({ anchoTile: 32, altoTile: 16 }), atlas: atlasFalso({ anchoTile: 32, altoTile: 16 }) });
  camara.irA(0, 512);
  assert.equal(cuadro(), false);
  assert.equal(chunks().length, 0);
  assert.equal(r.metricas.dibujos, ctx.dibujos.length);
  assert.ok(ctx.dibujos.length > 100 && ctx.dibujos.length < 500, `${ctx.dibujos.length}`);
  let anterior = -Infinity;
  for (const { args } of ctx.dibujos) {
    const [x, y, ancho, alto] = args.slice(5);
    assert.ok(y >= anterior);
    assert.ok(x < 320 && x + ancho > 0 && y < 240 && y + alto > 0, 'nada fuera de la pantalla');
    anterior = y;
  }
});

test('respeta opacidad, parallax, desplazamiento, visibilidad y orden; avisa del tinte una vez', t => {
  const avisos = t.mock.method(console, 'warn', () => {});
  const { mapa, r, ctx, cuadro } = escena({ capas: 2 });
  r.cargarChunksVisibles();
  cuadro();
  const referencia = ctx.dibujos[0].args.slice(5, 7);
  Object.assign(mapa.capas[0], { opacidad: 0.5, desplazamientoX: 8, tinte: 0xff0000, orden: 5 });
  mapa.capas[1].parallaxY = 0.5;
  mapa.version++;
  r.cargarChunksVisibles();
  cuadro();
  cuadro();
  assert.equal(ctx.dibujos.at(-1).alfa, 0.5, 'la capa 0 quedó arriba');
  assert.equal(ctx.dibujos.at(-4).args[5], referencia[0] + 8);
  assert.equal(ctx.dibujos[0].args[6], referencia[1] + 256);
  assert.equal(avisos.mock.callCount(), 1);
  mapa.capas[0].visible = false;
  mapa.capas[1].ordenada = true;
  cuadro();
  assert.equal(ctx.dibujos.length, 0);
});

test('pasadas: dibujar2D en su orden; sin él se omite y avisa una vez', t => {
  const avisos = t.mock.method(console, 'warn', () => {});
  let momento = -1, destruidas = 0;
  const pasadas = [
    { orden: 0.5, dibujar2D: (contexto, c) => { momento = contexto.dibujos.length; assert.equal(c.escala, 1); }, destruir() { destruidas++; } },
    { orden: 2, destruir() { destruidas++; } },
  ];
  const { r, cuadro, chunks } = escena({ capas: 2, pasadas });
  r.cargarChunksVisibles();
  cuadro();
  cuadro();
  assert.equal(momento, 4);
  assert.equal(avisos.mock.callCount(), 1);
  const lienzos = chunks();
  r.destruir();
  assert.equal(destruidas, 2);
  assert.ok(lienzos.every(l => l.width === 0));
  assert.equal(r.dibujar(0), false);
});

test('redimensionar limita la densidad a 1 por defecto', () => {
  const { camara, lienzo, r, cuadro } = escena();
  camara.fijarMedidas(320, 240, 2);
  r.redimensionar(640, 480);
  assert.deepEqual([lienzo.width, lienzo.height], [320, 240]);
  cuadro();
  assert.equal(r.metricas.ruta, 'canvas2d');
});

test('atlas sin páginas: las recompone y dibuja al tenerlas', async () => {
  const atlas = atlasFalso({ recomponer: async () => [PAGINA] });
  atlas.liberarPaginas();
  const { r, cuadro } = escena({ atlas });
  assert.equal(cuadro(), true);
  assert.equal(r.metricas.dibujos, 0);
  await new Promise(listo => setImmediate(listo));
  cuadro();
  assert.ok(r.metricas.dibujos > 0);
});

test('zoomMinimoSugerido mantiene los chunks visibles dentro de los lienzos', () => {
  const { camara, r } = escena({ capas: 2, lienzosMaximos: 48, lado: 512 });
  camara.zoomMinimo = 0.01;
  camara.irA(4096, 4096);
  camara.zoomEn(r.zoomMinimoSugerido, 160, 120);
  camara.irA(4097, 4097);
  assert.equal(r.cargarChunksVisibles(), 0);
  assert.equal(r.metricas.dibujos > 0, true);
  assert.ok(r.metricas.ranurasUsadas <= 48);
});

test('valida las opciones al crear', () => {
  const { mapa, camara, atlas, lienzo } = escena();
  for (const opciones of [{ lienzo: null }, { lienzosMaximos: 0 }, { repintadosPorCuadro: 1.5 }, { fondo: -1 }, { densidadMaxima: 0 }]) {
    assert.throws(() => crearRenderizadorCanvas2D({ lienzo, mapa, camara, atlas, ...opciones }), e => e.codigo === 'OPCION_INVALIDA');
  }
});
