import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { crearCamara, crearMapa } from '@greenborn/mapa-tiles';
import { ortogonal, isometrica, hexagonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearAtlas, planificarAtlas } from '@greenborn/mapa-tiles/atlas';
import { crearAnimador } from '@greenborn/mapa-tiles/animaciones';
import { crearRenderizadorWebGL2 } from '@greenborn/mapa-tiles/webgl2';
import { crearEstadoGL } from '../src/webgl2/estado.js';
import { crearProgramas } from '../src/webgl2/programas.js';
import { crearGLFalso } from './ayudas/gl-falso.js';

const codigo = c => e => e.codigo === c;
const chunksSubidos = falso => falso.de('texSubImage2D').filter(a => a[4] === 32 && a[5] === 32);

function crearLienzoFalso(gl) {
  const oyentes = new Map();
  return {
    width: 0, height: 0,
    atributos: null,
    getContext(tipo, atributos) { this.atributos = atributos; return tipo === 'webgl2' ? gl : null; },
    addEventListener: (nombre, f) => oyentes.set(nombre, f),
    removeEventListener: nombre => oyentes.delete(nombre),
    emitir(nombre) {
      const evento = { prevenido: false, preventDefault() { this.prevenido = true; } };
      oyentes.get(nombre)?.(evento);
      return evento;
    },
    oyentes,
  };
}

function atlasDePrueba({ animaciones = [], nivelesMip = 0, recomponer = null } = {}) {
  const plan = planificarAtlas({ anchoTile: 32, altoTile: 32, cantidad: 8, nivelesMip });
  const pagina = () => ({ width: plan.anchoPagina, height: plan.altoPagina });
  return crearAtlas({
    plan, paginas: [pagina()], cantidad: 8, anchoTile: 32, altoTile: 32, animaciones,
    opacos: new Uint8Array(8192), recomponer: recomponer ? async () => [pagina()] : null,
  });
}

/** Mapa de 4 capas que llenan el chunk (0, 0), cámara de 320 x 240 centrada en él. */
function armar({ capas = 4, proyeccion = ortogonal({ anchoTile: 32, altoTile: 32 }), atlas = atlasDePrueba(), opciones = {}, mapaVacio = false, respuestas } = {}) {
  const falso = crearGLFalso({ respuestas });
  falso.gl.drawingBufferWidth = 320;
  falso.gl.drawingBufferHeight = 240;
  const lienzo = crearLienzoFalso(falso.gl);
  const mapa = crearMapa({ proyeccion });
  for (let c = 0; c < capas; c++) {
    mapa.agregarCapa({ nombre: `capa${c}` });
    if (!mapaVacio) mapa.rellenar(c, 0, 0, 32, 32, 1);
  }
  const camara = crearCamara({ x: 512, y: 512 });
  camara.fijarMedidas(320, 240, 1);
  const r = crearRenderizadorWebGL2({ lienzo, mapa, camara, atlas, ...opciones });
  return { falso, lienzo, mapa, camara, atlas, r };
}

test('crea el contexto con los atributos acordados y rechaza opciones inválidas', () => {
  const { lienzo } = armar();
  assert.deepEqual(lienzo.atributos, { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  assert.throws(() => armar({ opciones: { ranuras: 100 } }), codigo('OPCION_INVALIDA'));
  assert.throws(() => armar({ opciones: { subidasPorCuadro: 0 } }), codigo('OPCION_INVALIDA'));
  assert.throws(() => armar({ opciones: { ruta: 'otra' } }), codigo('OPCION_INVALIDA'));
  assert.throws(() => crearRenderizadorWebGL2({ mapa: {}, camara: {}, atlas: {} }), codigo('OPCION_INVALIDA'));
  assert.throws(() => crearRenderizadorWebGL2({ lienzo: { getContext: () => null }, mapa: {}, camara: {}, atlas: atlasDePrueba() }), codigo('SIN_WEBGL2'));
});

test('4 capas son 4 drawArraysInstanced y las métricas lo reflejan', () => {
  const { falso, r } = armar();
  falso.vaciar();
  assert.equal(r.dibujar(0), false);
  assert.equal(falso.contar('drawArraysInstanced'), 4);
  assert.equal(r.metricas.dibujos, 4);
  const [modo, primero, vertices, instancias] = falso.de('drawArraysInstanced')[0];
  assert.deepEqual([modo, primero, vertices], ['TRIANGLE_STRIP', 0, 4]);
  assert.equal(instancias, 11 * 9);   // 320 x 240 con la vista empezando en (352, 392)
  assert.equal(r.metricas.instancias, 4 * instancias);
  assert.equal(r.metricas.subidas, 4);
  assert.equal(r.metricas.ranurasUsadas, 4);
  assert.equal(r.metricas.ruta, 'instancias');
  // Celdas 2 MB, directorio 4 capas, atlas y marcos.
  assert.ok(r.metricas.bytesGpu >= 2 * 1024 * 1024 + 64 * 64 * 4 * 2);
});

test('mover la cámara sin chunks nuevos no llama a ningún tex*', () => {
  const { falso, camara, r } = armar();
  r.dibujar(0);
  falso.vaciar();
  camara.mover(-40, 25);
  r.dibujar(16);
  assert.deepEqual(falso.llamadas.filter(l => l.nombre.startsWith('tex')), []);
  assert.equal(falso.contar('drawArraysInstanced'), 4);
});

test('un cuadro sin cambios no reenvía uniforms ni enlaces', () => {
  const { falso, r } = armar({ capas: 1 });
  r.dibujar(0);
  falso.vaciar();
  r.dibujar(16);
  assert.deepEqual(falso.llamadas.map(l => l.nombre), ['viewport', 'clearColor', 'clear', 'drawArraysInstanced']);
});

test('editar un tile sube exactamente un chunk, desde la página del almacén', () => {
  const { falso, mapa, r } = armar();
  r.dibujar(0);
  falso.vaciar();
  mapa.fijarCelda(2, 12, 13, 3);
  r.dibujar(16);
  assert.equal(falso.contar('texSubImage2D'), 1);
  const [a] = chunksSubidos(falso);
  assert.equal(a.length, 10);
  const i = mapa.indiceChunk(2, 0, 0);
  assert.equal(a[9], mapa.almacen.desplazamiento(i));
  assert.equal(a[8][a[9] + 13 * 32 + 12], 3);
});

test('toda subida ocurre antes del primer draw', () => {
  const atlas = atlasDePrueba({ animaciones: [{ id: 1, cuadros: [{ id: 1, ms: 100 }, { id: 2, ms: 100 }] }] });
  const { falso, mapa, r } = armar({ atlas, opciones: { animador: crearAnimador({ atlas }) } });
  r.dibujar(0);
  mapa.fijarCelda(3, 1, 1, 4);
  mapa.rellenar(1, 0, 0, 32, 32, 1);
  mapa.fijarCelda(1, 2, 2, 5);
  falso.vaciar();
  r.dibujar(150);
  const nombres = falso.llamadas.map(l => l.nombre);
  const primerDibujo = nombres.indexOf('drawArraysInstanced');
  assert.ok(nombres.lastIndexOf('texSubImage2D') < primerDibujo);
  assert.equal(chunksSubidos(falso).length, 2);
  // La fila 0 de la animación también se subió.
  const animacion = falso.de('texSubImage2D').find(a => a[4] === 256);
  assert.deepEqual([animacion[3], animacion[5], animacion[8][1]], [0, 1, 2]);
});

test('respeta el tope de subidas e informa lo pendiente', () => {
  const { falso, r } = armar({ opciones: { subidasPorCuadro: 3 } });
  falso.vaciar();
  assert.equal(r.dibujar(0), true);
  assert.equal(chunksSubidos(falso).length, 3);
  assert.equal(r.dibujar(16), false);
  assert.equal(chunksSubidos(falso).length, 4);
});

test('cargarChunksVisibles sube sin tope', () => {
  const { falso, r } = armar({ opciones: { subidasPorCuadro: 1 } });
  falso.vaciar();
  assert.equal(r.cargarChunksVisibles(), 0);
  assert.equal(chunksSubidos(falso).length, 4);
  assert.equal(falso.contar('drawArraysInstanced'), 0);
});

test('las capas invisibles, ordenadas o sin opacidad no se dibujan ni piden chunks', () => {
  const { falso, mapa, r } = armar();
  mapa.capas[0].visible = false;
  mapa.capas[1].ordenada = true;
  mapa.capas[2].opacidad = 0;
  falso.vaciar();
  r.dibujar(0);
  assert.equal(falso.contar('drawArraysInstanced'), 1);
  assert.equal(chunksSubidos(falso).length, 1);
});

test('mezcla apagada en capas opacas y tinte premultiplicado', () => {
  const { falso, mapa, r } = armar({ capas: 2 });
  mapa.capas[0].opaca = true;
  mapa.capas[1].opacidad = 0.5;
  mapa.capas[1].tinte = 0xff0000;
  falso.vaciar();
  r.dibujar(0);
  const secuencia = falso.llamadas.filter(l => ['enable', 'disable', 'drawArraysInstanced'].includes(l.nombre) && l.args[0] !== 'DEPTH_TEST')
    .map(l => (l.nombre === 'drawArraysInstanced' ? 'dibujo' : `${l.nombre} ${l.args[0]}`));
  assert.deepEqual(secuencia, ['disable BLEND', 'dibujo', 'enable BLEND', 'dibujo']);
  assert.deepEqual(falso.de('blendFunc'), [['ONE', 'ONE_MINUS_SRC_ALPHA']]);
  assert.deepEqual(falso.de('uniform4f').filter(a => a[0].uniform === 'uTinte').at(-1).slice(1), [0.5, 0, 0, 0.5]);
});

test('uniforms: desplazamiento redondeado al píxel y fila de la capa en el directorio', () => {
  const { falso, camara, r } = armar({ capas: 2 });
  camara.irA(512.3, 512.7);
  falso.vaciar();
  r.dibujar(0);
  const vista = falso.de('uniform4f').filter(a => a[0].uniform === 'uVista')[0].slice(1);
  // Origen de la vista (352.3, 392.7): el primer tile es el (10, 11), en (320, 352).
  assert.deepEqual(vista, [-32, -41, 2 / 320, -2 / 240]);
  const recorrido = falso.de('uniform4i').filter(a => a[0].uniform === 'uRecorrido').map(a => a.slice(1));
  assert.deepEqual(recorrido, [[10, 11, 12, 0], [10, 11, 12, 64]]);
});

test('ANIMADA solo en las capas con algún chunk visible animado', () => {
  const atlas = atlasDePrueba({ animaciones: [{ id: 2, cuadros: [{ id: 2, ms: 100 }, { id: 3, ms: 100 }] }] });
  const { falso, mapa, r } = armar({ capas: 2, atlas, opciones: { animador: crearAnimador({ atlas }) } });
  const fuentes = falso.de('shaderSource').map(a => a[1]);
  assert.equal(fuentes.length, 4);
  assert.equal(fuentes.filter(f => f.startsWith('#version 300 es\n#define RECORRIDO 0\n#define ANIMADA\n')).length, 2);
  falso.vaciar();
  r.dibujar(0);
  assert.equal(falso.contar('useProgram'), 1);
  mapa.fijarCelda(1, 12, 13, 2);
  falso.vaciar();
  r.dibujar(16);
  assert.equal(falso.contar('useProgram'), 1);   // cambia a la variante animada para la segunda capa
  assert.equal(falso.contar('createProgram'), 0);
});

test('compila la variante del recorrido de cada proyección', () => {
  for (const [proyeccion, recorrido] of [[isometrica({ anchoTile: 64, altoTile: 32 }), 1], [hexagonal({ anchoTile: 32, altoTile: 32, lado: 16, eje: 'x' }), 2]]) {
    const { falso, r } = armar({ proyeccion, capas: 1 });
    assert.ok(falso.de('shaderSource')[0][1].includes(`#define RECORRIDO ${recorrido}\n`));
    r.dibujar(0);
    assert.equal(falso.contar('drawArraysInstanced'), 1);
  }
});

test('las pasadas se intercalan por orden y reciben el cuadro', () => {
  const registro = [];
  const pasada = {
    orden: 0.5,
    iniciar: motor => registro.push(motor.atlasGpu ? 'iniciar' : 'mal'),
    dibujar(cuadro) { registro.push([cuadro.motor.gl.drawArraysInstanced === undefined, cuadro.ahora, cuadro.ancho, cuadro.escala]); cuadro.motor.gl.pasada(); cuadro.metricas.dibujos++; },
    perder() {}, destruir: () => registro.push('destruir'),
  };
  const { falso, r } = armar({ capas: 2, opciones: { pasadas: [pasada] } });
  falso.vaciar();
  r.dibujar(7);
  assert.deepEqual(falso.llamadas.filter(l => l.nombre === 'pasada' || l.nombre === 'drawArraysInstanced').map(l => l.nombre),
    ['drawArraysInstanced', 'pasada', 'drawArraysInstanced']);
  assert.equal(r.metricas.dibujos, 3);
  pasada.orden = 5;
  falso.vaciar();
  r.dibujar(8);
  assert.equal(falso.llamadas.at(-1).nombre, 'pasada');
  r.destruir();
  assert.deepEqual(registro, ['iniciar', [false, 7, 320, 1], [false, 8, 320, 1], 'destruir']);
});

test('agregar capas después de crear el renderizador rehace el directorio', () => {
  const { falso, mapa, r } = armar({ capas: 1 });
  r.dibujar(0);
  const antes = r.metricas.bytesGpu;
  mapa.agregarCapa({ nombre: 'otra' });
  mapa.rellenar(1, 0, 0, 32, 32, 1);
  falso.vaciar();
  r.dibujar(16);
  assert.equal(falso.contar('drawArraysInstanced'), 2);
  assert.equal(chunksSubidos(falso).length, 2);
  assert.equal(r.metricas.bytesGpu, antes + 64 * 64 * 2);
});

test('atlas: sube las páginas, los marcos y libera las páginas recomponibles', () => {
  const atlas = atlasDePrueba({ nivelesMip: 2, recomponer: true });
  const { falso } = armar({ atlas });
  assert.equal(falso.de('texStorage3D')[0][1], 3);
  assert.equal(falso.contar('texSubImage3D'), 1);
  assert.equal(falso.contar('generateMipmap'), 1);
  assert.ok(falso.de('pixelStorei').some(([n, v]) => n === 'UNPACK_PREMULTIPLY_ALPHA_WEBGL' && v === true));
  assert.ok(falso.de('texParameteri').some(a => a[2] === 'NEAREST_MIPMAP_NEAREST'));
  assert.equal(atlas.paginas, null);
});

test('pérdida y recuperación del contexto', async () => {
  const atlas = atlasDePrueba({ recomponer: true, animaciones: [{ id: 1, cuadros: [{ id: 1, ms: 100 }, { id: 2, ms: 100 }] }] });
  const registro = [];
  const pasada = { orden: 9, iniciar: () => registro.push('iniciar'), dibujar() {}, perder: () => registro.push('perder'), destruir() {} };
  const { falso, lienzo, r } = armar({ atlas, opciones: { animador: crearAnimador({ atlas }), pasadas: [pasada] } });
  r.dibujar(0);
  const bytes = r.metricas.bytesGpu;
  falso.vaciar();
  assert.equal(lienzo.emitir('webglcontextlost').prevenido, true);
  assert.equal(r.contextoPerdido, true);
  assert.equal(r.dibujar(16), false);
  assert.equal(r.cargarChunksVisibles(), 0);
  assert.deepEqual(falso.llamadas, []);

  lienzo.emitir('webglcontextrestored');
  assert.equal(r.contextoPerdido, false);
  assert.equal(r.dibujar(32), true);   // recomponiendo el atlas
  await new Promise(resolver => setImmediate(resolver));
  falso.vaciar();
  assert.equal(r.dibujar(48), false);
  assert.equal(falso.contar('drawArraysInstanced'), 4);
  assert.equal(chunksSubidos(falso).length, 4);
  assert.equal(r.metricas.bytesGpu, bytes);
  assert.deepEqual(registro, ['iniciar', 'perder', 'iniciar']);
});

test('al recuperar el contexto la tabla de animación se sube entera', () => {
  const atlas = atlasDePrueba({ animaciones: [{ id: 1, cuadros: [{ id: 1, ms: 100 }, { id: 2, ms: 100 }] }] });
  const { falso, lienzo } = armar({ atlas, opciones: { animador: crearAnimador({ atlas }) } });
  const entera = () => falso.de('texSubImage2D').filter(a => a[4] === 256 && a[5] === 32).length;
  assert.equal(entera(), 1);
  lienzo.emitir('webglcontextlost');
  lienzo.emitir('webglcontextrestored');
  assert.equal(entera(), 2);
});

test('destruir libera cada recurso creado y quita los oyentes', () => {
  const atlas = atlasDePrueba({ animaciones: [{ id: 1, cuadros: [{ id: 1, ms: 100 }, { id: 2, ms: 100 }] }] });
  const { falso, lienzo, r } = armar({ atlas, opciones: { animador: crearAnimador({ atlas }) } });
  r.dibujar(0);
  r.destruir();
  r.destruir();
  for (const tipo of ['Texture', 'Program', 'Shader', 'VertexArray', 'Buffer']) {
    assert.equal(falso.contar(`delete${tipo}`), falso.contar(`create${tipo}`), tipo);
  }
  assert.equal(lienzo.oyentes.size, 0);
  assert.equal(r.dibujar(16), false);
});

test('invalidarEstado vuelve a enlazar todo en el cuadro siguiente', () => {
  const { falso, r } = armar({ capas: 1 });
  r.dibujar(0);
  r.invalidarEstado();
  falso.vaciar();
  r.dibujar(16);
  for (const nombre of ['useProgram', 'bindVertexArray', 'bindTexture', 'bindSampler', 'disable']) assert.ok(falso.contar(nombre) > 0, nombre);
});

test('con un gl ajeno redimensiona su lienzo solo si cambia', () => {
  const falso = crearGLFalso();
  let escrituras = 0, ancho = 0;
  Object.defineProperty(falso.gl, 'canvas', { value: { get width() { return ancho; }, set width(v) { ancho = v; escrituras++; }, height: 0 } });
  const mapa = crearMapa({ proyeccion: ortogonal({ anchoTile: 32, altoTile: 32 }) });
  const r = crearRenderizadorWebGL2({ gl: falso.gl, mapa, camara: crearCamara(), atlas: atlasDePrueba() });
  r.redimensionar(100, 50);
  r.redimensionar(100, 50);
  assert.equal(escrituras, 1);
  assert.equal(r.dibujar(0), false);   // lienzo sin tamaño de dibujo: no dibuja
});

test('zoomMinimoSugerido respeta el tope de instancias', () => {
  const { camara, r } = armar({ capas: 1, opciones: { instanciasMaximas: 1000 } });
  const zoom = r.zoomMinimoSugerido;
  const tiles = z => (Math.ceil(camara.ancho / z / 32) + 1) * (Math.ceil(camara.alto / z / 32) + 1);
  assert.ok(zoom > 0 && zoom < 1);
  assert.ok(tiles(zoom * 1.1) <= 1100 && tiles(zoom / 1.2) > 1000);
});

test('avisa una sola vez si se supera el tope, y dibuja igual', t => {
  const aviso = t.mock.method(console, 'warn', () => {});
  const { falso, r } = armar({ capas: 1, opciones: { instanciasMaximas: 10 } });
  falso.vaciar();
  r.dibujar(0);
  r.dibujar(16);
  assert.equal(aviso.mock.callCount(), 1);
  assert.equal(falso.contar('drawArraysInstanced'), 2);
});

test('error de compilación: SHADER_INVALIDO con registro y código numerado', () => {
  assert.throws(() => armar({
    respuestas: { getProgramParameter: () => false, getShaderParameter: () => false, getShaderInfoLog: () => 'línea rota' },
  }), e => e.codigo === 'SHADER_INVALIDO' && e.message.includes('línea rota') && e.message.includes('1: #version 300 es'));
});

test('programas: resuelve los uniforms una vez y admite registrar shaders', () => {
  const falso = crearGLFalso();
  const programas = crearProgramas(falso.gl);
  programas.registrar('propio', { vertice: 'uniform highp vec2 uUno;', fragmento: 'uniform sampler2D uDos;' });
  const a = programas.obtener('propio', {});
  assert.equal(programas.obtener('propio', {}), a);
  assert.deepEqual(Object.keys(a.u), ['uUno', 'uDos']);
  assert.equal(falso.contar('createProgram'), 1);
  assert.throws(() => programas.obtener('otro', {}), codigo('SHADER_INVALIDO'));
});

test('estado: textura deja activa la unidad pedida aunque ya esté enlazada', () => {
  const falso = crearGLFalso();
  const estado = crearEstadoGL(falso.gl);
  const t = {};
  estado.textura(0, 'TEXTURE_2D', t);
  estado.textura(1, 'TEXTURE_2D', {});
  falso.vaciar();
  estado.textura(0, 'TEXTURE_2D', t);
  assert.deepEqual(falso.llamadas.map(l => l.nombre), ['activeTexture']);
});

test('el renderizador no usa window ni document', () => {
  const carpeta = new URL('../src/webgl2/', import.meta.url);
  for (const f of readdirSync(carpeta)) {
    assert.doesNotMatch(readFileSync(new URL(f, carpeta), 'utf8'), /\b(window|document)\s*[.[]/, f);
  }
});
