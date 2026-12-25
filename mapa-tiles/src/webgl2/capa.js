// Preparación (residencia de chunks) y dibujo de una capa (PLAN_MAPA_TILES.md, 6.3 y 6.4). Interno.
// Todo corre en cada cuadro: sin asignaciones.
import { BITS_CHUNK, CHUNK_ANIMADO, LADO_DIRECTORIO } from '../nucleo/constantes.js';
import { UNIDAD_ATLAS } from './atlas-gpu.js';

export const UNIDAD_CELDAS = 0;
export const UNIDAD_DIRECTORIO = 1;
export const UNIDAD_ANIMACION = 3;
/** Más chunks por eje que estos y el directorio toroidal se pisa a sí mismo. */
export const CHUNKS_POR_EJE = LADO_DIRECTORIO - 1;

// Posiciones de `previos`: último valor enviado de cada uniform que cambia por capa.
const RECORRIDO = 0, VISTA = 4, IMAGEN = 8, TEXELES = 12, PASO = 16, GRILLA = 20, TINTE = 24, TAMANO_PREVIOS = 28;

/** Datos de una capa entre la preparación y el dibujo. */
export function crearDatosCapa() {
  return {
    rango: new Int32Array(4),        // ox, oy, columnas, filas
    limites: new Int32Array(4),
    origen: new Float64Array(2),     // origen de la vista de la capa
    fin: new Float64Array(2),        // esquina opuesta de la vista de la capa
    d: new Float64Array(2),          // instancia (0, 0) respecto del origen de la vista
    mundo: new Float64Array(2),
    caja: new Float64Array(4),
    atlasGpu: null,
    animada: false,
    instancias: 0,
    sinLugar: 0,
    excedida: false,
  };
}

/** Constantes de una variante del shader de capa y memoria de sus uniforms. */
export function crearVarianteCapa(gl, estado, programa, proyeccion, bitsRanura) {
  const u = programa.u;
  estado.usar(programa.programa);
  gl.uniform1i(u.uCeldas, UNIDAD_CELDAS);
  gl.uniform1i(u.uDirectorio, UNIDAD_DIRECTORIO);
  gl.uniform1i(u.uAtlas, UNIDAD_ATLAS);
  if (u.uAnimacion !== undefined) gl.uniform1i(u.uAnimacion, UNIDAD_ANIMACION);
  gl.uniform1i(u.uBitsRanura, bitsRanura);
  gl.uniform3f(u.uMalla, proyeccion.A, proyeccion.B, proyeccion.C);
  return { programa: programa.programa, u, previos: new Float64Array(TAMANO_PREVIOS).fill(NaN) };
}

/** Calcula la parte visible de la capa y pide a `ranuras` todos los chunks de esa parte. */
export function prepararCapa(datos, capa, mapa, camara, ranuras, ancho, alto, permiteAnimacion) {
  const proyeccion = mapa.proyeccion, atlas = datos.atlasGpu.atlas;
  const { rango, origen, d, mundo } = datos;
  const escala = camara.zoom * camara.dpr;
  const x0 = camara.x * capa.parallaxX - camara.ancho / (2 * camara.zoom) - capa.desplazamientoX;
  const y0 = camara.y * capa.parallaxY - camara.alto / (2 * camara.zoom) - capa.desplazamientoY;
  const x1 = x0 + ancho / escala, y1 = y0 + alto / escala;
  const cajaX = atlas.anclaX;
  const cajaY = atlas.anclaY === null ? proyeccion.altoTile - atlas.altoTile : atlas.anclaY;
  origen[0] = x0;
  origen[1] = y0;
  datos.fin[0] = x1;
  datos.fin[1] = y1;

  proyeccion.rangoVisible(x0, y0, x1, y1, cajaX, cajaY, atlas.anchoTile, atlas.altoTile, rango);
  datos.instancias = rango[2] * rango[3];
  datos.animada = false;
  datos.sinLugar = 0;
  datos.excedida = false;
  if (datos.instancias === 0) return;

  proyeccion.tileAMundo(rango[0], rango[1], mundo);
  let dx = mundo[0] - x0, dy = mundo[1] - y0;
  if (camara.pixelPerfecto) {
    dx = Math.round(dx * escala) / escala;
    dy = Math.round(dy * escala) / escala;
  }
  d[0] = dx;
  d[1] = dy;

  pedirChunks(datos, capa, mapa, ranuras, permiteAnimacion);
}

/**
 * Pide los chunks del rango ya calculado. Va aparte para que el bucle no agote el presupuesto de inlining de
 * `prepararCapa`: si `rangoVisible` no se integra ahí, cada cuadro se asignan los números que recibe. Por lo mismo la
 * vista llega en `datos` y no como argumentos.
 */
function pedirChunks(datos, capa, mapa, ranuras, permiteAnimacion) {
  const proyeccion = mapa.proyeccion, atlas = datos.atlasGpu.atlas;
  const { rango, limites, origen, fin, caja } = datos;
  const cajaX = atlas.anclaX;
  const cajaY = atlas.anclaY === null ? proyeccion.altoTile - atlas.altoTile : atlas.anclaY;

  proyeccion.limitesDeRango(rango, limites);
  const cx0 = limites[0] >> BITS_CHUNK, cy0 = limites[1] >> BITS_CHUNK;
  const cx1 = limites[2] >> BITS_CHUNK, cy1 = limites[3] >> BITS_CHUNK;
  datos.excedida = cx1 - cx0 >= CHUNKS_POR_EJE || cy1 - cy0 >= CHUNKS_POR_EJE;

  // Lo que las imágenes sobresalen de sus celdas.
  const izquierda = Math.min(0, cajaX), arriba = Math.min(0, cajaY);
  const derecha = Math.max(0, cajaX + atlas.anchoTile - proyeccion.anchoTile);
  const abajo = Math.max(0, cajaY + atlas.altoTile - proyeccion.altoTile);
  const almacen = mapa.almacen, indice = capa.indice;
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      proyeccion.cajaDeChunk(cx, cy, caja);
      if (caja[0] + izquierda >= fin[0] || caja[2] + derecha <= origen[0]
        || caja[1] + arriba >= fin[1] || caja[3] + abajo <= origen[1]) continue;
      const i = almacen.buscar(indice, cx, cy);
      let version = 0;
      if (i >= 0) {
        version = almacen.version[i];
        if (permiteAnimacion && (almacen.banderas[i] & CHUNK_ANIMADO) !== 0) datos.animada = true;
      }
      if (ranuras.pedir(indice, cx, cy, i, version) < 0) datos.sinLugar++;
    }
  }
}

function cambia(previos, en, a, b, c, d) {
  if (previos[en] === a && previos[en + 1] === b && previos[en + 2] === c && previos[en + 3] === d) return false;
  previos[en] = a;
  previos[en + 1] = b;
  previos[en + 2] = c;
  previos[en + 3] = d;
  return true;
}

/** Un draw call con todas las instancias de la capa. El VAO vacío y la textura de celdas ya están enlazados. */
export function dibujarCapa(gl, estado, variante, datos, capa, proyeccion, escala, ancho, alto, metricas) {
  const { u, previos } = variante;
  const { rango, d, atlasGpu } = datos;
  const atlas = atlasGpu.atlas, plan = atlas.plan;

  estado.usar(variante.programa);
  estado.enlazar(UNIDAD_ATLAS, gl.TEXTURE_2D_ARRAY, atlasGpu.textura);
  estado.mezcla(!(capa.opaca && capa.opacidad >= 1));

  const fila = capa.indice * LADO_DIRECTORIO;
  if (cambia(previos, RECORRIDO, rango[0], rango[1], rango[2], fila)) gl.uniform4i(u.uRecorrido, rango[0], rango[1], rango[2], fila);

  const escalaX = 2 * escala / ancho, escalaY = -2 * escala / alto;
  if (cambia(previos, VISTA, d[0], d[1], escalaX, escalaY)) gl.uniform4f(u.uVista, d[0], d[1], escalaX, escalaY);

  const cajaX = atlas.anclaX;
  const cajaY = atlas.anclaY === null ? proyeccion.altoTile - atlas.altoTile : atlas.anclaY;
  if (cambia(previos, IMAGEN, cajaX, cajaY, atlas.anchoTile, atlas.altoTile)) {
    gl.uniform4f(u.uImagen, cajaX, cajaY, atlas.anchoTile, atlas.altoTile);
  }

  // Un texel de la imagen mide un px de mundo.
  const lod = Math.min(plan.nivelesMip, Math.max(0, Math.floor(Math.log2(1 / escala) + 0.5)));
  const borde = 0.5 * (1 << lod);
  if (cambia(previos, TEXELES, atlas.anchoTile, atlas.altoTile, borde, lod)) {
    gl.uniform4f(u.uTexeles, atlas.anchoTile, atlas.altoTile, borde, lod);
  }

  const invX = 1 / plan.anchoPagina, invY = 1 / plan.altoPagina;
  if (cambia(previos, PASO, plan.pasoX, plan.pasoY, invX, invY)) gl.uniform4f(u.uPaso, plan.pasoX, plan.pasoY, invX, invY);

  const columnas = (1 << plan.bitsColumnas) - 1, filas = (1 << plan.bitsFilas) - 1, bits = plan.bitsColumnas + plan.bitsFilas;
  if (cambia(previos, GRILLA, columnas, plan.bitsColumnas, filas, bits)) {
    gl.uniform4i(u.uGrilla, columnas, plan.bitsColumnas, filas, bits);
  }

  const opacidad = capa.opacidad, tinte = capa.tinte;
  const r = ((tinte >> 16) & 255) / 255 * opacidad, g = ((tinte >> 8) & 255) / 255 * opacidad, b = (tinte & 255) / 255 * opacidad;
  if (cambia(previos, TINTE, r, g, b, opacidad)) gl.uniform4f(u.uTinte, r, g, b, opacidad);

  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, datos.instancias);
  metricas.dibujos++;
  metricas.instancias += datos.instancias;
}
