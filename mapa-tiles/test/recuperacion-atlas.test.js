// Recuperación del contexto (PLAN_MAPA_TILES.md, 6.5) con pasadas que usan un atlas propio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCamara, crearMapa } from '@greenborn/mapa-tiles';
import { ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearAtlas, planificarAtlas } from '@greenborn/mapa-tiles/atlas';
import { crearLoteSprites, pasadaSprites } from '@greenborn/mapa-tiles/sprites';
import { crearRenderizadorWebGL2 } from '@greenborn/mapa-tiles/webgl2';
import { crearGLFalso } from './ayudas/gl-falso.js';

function atlasRecomponible() {
  const plan = planificarAtlas({ anchoTile: 32, altoTile: 32, cantidad: 8 });
  const pagina = () => ({ width: plan.anchoPagina, height: plan.altoPagina });
  return crearAtlas({
    plan, paginas: [pagina()], cantidad: 8, anchoTile: 32, altoTile: 32,
    opacos: new Uint8Array(8192), recomponer: async () => [pagina()],
  });
}

/** Renderizador con una pasada de sprites cuyo atlas no es el de las capas. */
function armar() {
  const falso = crearGLFalso();
  falso.gl.drawingBufferWidth = 320;
  falso.gl.drawingBufferHeight = 240;
  const oyentes = new Map();
  const lienzo = {
    width: 320, height: 240, getContext: () => falso.gl,
    addEventListener: (n, f) => oyentes.set(n, f), removeEventListener: n => oyentes.delete(n),
    emitir: n => oyentes.get(n)?.({ preventDefault() {} }),
  };
  const mapa = crearMapa({ proyeccion: ortogonal({ anchoTile: 32, altoTile: 32 }) });
  mapa.agregarCapa({ nombre: 'suelo' });
  mapa.rellenar(0, 0, 0, 32, 32, 1);
  const camara = crearCamara({ x: 512, y: 512 });
  camara.fijarMedidas(320, 240, 1);
  const atlas = atlasRecomponible(), atlasSprites = atlasRecomponible();
  const lote = crearLoteSprites({ capacidad: 4 });
  lote.agregar(1, 512, 512);
  const pasada = pasadaSprites({ lote, atlas: atlasSprites, orden: 9 });
  const r = crearRenderizadorWebGL2({ lienzo, mapa, camara, atlas, pasadas: [pasada] });
  return { falso, lienzo, r, atlasSprites };
}

const esperar = () => new Promise(resolver => setImmediate(resolver));

function comprobarRecuperado({ falso, r, atlasSprites }) {
  falso.vaciar();
  r.dibujar(32);
  assert.equal(falso.contar('drawArraysInstanced'), 2);   // la capa y los sprites
  assert.equal(atlasSprites.paginas, null);                // se volvieron a subir y liberar
}

test('recuperar el contexto recompone el atlas propio de una pasada', async t => {
  const errores = t.mock.method(console, 'error');
  const armado = armar();
  const { falso, lienzo, r, atlasSprites } = armado;
  r.dibujar(0);
  assert.equal(atlasSprites.paginas, null);
  const bytes = r.metricas.bytesGpu;
  falso.vaciar();

  lienzo.emitir('webglcontextlost');
  lienzo.emitir('webglcontextrestored');
  await esperar();
  assert.equal(errores.mock.callCount(), 0);
  assert.equal(falso.contar('texSubImage3D'), 2);
  comprobarRecuperado(armado);
  assert.equal(r.metricas.bytesGpu, bytes);
});

test('una segunda pérdida durante la recomposición no olvida el atlas de la pasada', async t => {
  const errores = t.mock.method(console, 'error');
  const armado = armar();
  const { lienzo, r } = armado;
  r.dibujar(0);
  lienzo.emitir('webglcontextlost');
  lienzo.emitir('webglcontextrestored');
  lienzo.emitir('webglcontextlost');   // antes de que termine `recomponer`
  lienzo.emitir('webglcontextrestored');
  await esperar();
  assert.equal(errores.mock.callCount(), 0);
  comprobarRecuperado(armado);
});
