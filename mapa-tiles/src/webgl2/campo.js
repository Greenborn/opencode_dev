// Ruta de campo (PLAN_MAPA_TILES.md, D1 y T18): un triángulo de pantalla completa que calcula el tile de cada píxel.
// Solo para cuadrículas rectas con la imagen igual a la celda. Interno. Todo corre en cada cuadro: sin asignaciones.
import { LADO_DIRECTORIO } from '../nucleo/constantes.js';
import { UNIDAD_ATLAS } from './atlas-gpu.js';
import { UNIDAD_ANIMACION, UNIDAD_CELDAS, UNIDAD_DIRECTORIO } from './capa.js';
import { esProyeccionRecta } from './oclusion.js';

/** En `ruta: 'auto'` se usa el campo si el tile mide menos que esto, en px de dispositivo. Provisorio: lo fija T29. */
export const UMBRAL_CAMPO = 12;

// Posiciones de `previos`: último valor enviado de cada uniform que cambia por capa.
const RECORRIDO = 0, CAMPO = 4, TEXELES = 8, PASO = 12, GRILLA = 16, TINTE = 20, TAMANO_PREVIOS = 24;

/** ¿La capa se dibuja por la ruta de campo? */
export function usaCampo(ruta, proyeccion, atlas, escala) {
  if (ruta === 'instancias' || !esProyeccionRecta(proyeccion)) return false;
  const ancho = proyeccion.anchoTile, alto = proyeccion.altoTile;
  const cajaY = atlas.anclaY === null ? alto - atlas.altoTile : atlas.anclaY;
  if (atlas.anclaX !== 0 || cajaY !== 0 || atlas.anchoTile !== ancho || atlas.altoTile !== alto) return false;
  return ruta === 'campo' || Math.min(ancho, alto) * escala < UMBRAL_CAMPO;
}

/** Constantes de una variante del shader de campo y memoria de sus uniforms. */
export function crearVarianteCampo(gl, estado, programa, proyeccion, bitsRanura) {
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

function cambia(previos, en, a, b, c, d) {
  if (previos[en] === a && previos[en + 1] === b && previos[en + 2] === c && previos[en + 3] === d) return false;
  previos[en] = a;
  previos[en + 1] = b;
  previos[en + 2] = c;
  previos[en + 3] = d;
  return true;
}

/** Un draw call para toda la capa. `datos` es el de `prepararCapa`: mismo origen y mismo `d` que las instancias. */
export function dibujarCampo(gl, estado, variante, datos, capa, escala, alto, metricas) {
  const { u, previos } = variante;
  const { rango, d, atlasGpu } = datos;
  const atlas = atlasGpu.atlas, plan = atlas.plan;

  estado.usar(variante.programa);
  estado.enlazar(UNIDAD_ATLAS, gl.TEXTURE_2D_ARRAY, atlasGpu.textura);
  estado.mezcla(!(capa.opaca && capa.opacidad >= 1));

  const fila = capa.indice * LADO_DIRECTORIO;
  if (cambia(previos, RECORRIDO, rango[0], rango[1], rango[2], fila)) gl.uniform4i(u.uRecorrido, rango[0], rango[1], rango[2], fila);

  const mundoPorPx = 1 / escala;
  if (cambia(previos, CAMPO, d[0], d[1], mundoPorPx, alto)) gl.uniform4f(u.uCampo, d[0], d[1], mundoPorPx, alto);

  const lod = Math.min(plan.nivelesMip, Math.max(0, Math.floor(Math.log2(mundoPorPx) + 0.5)));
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

  gl.drawArrays(gl.TRIANGLES, 0, 3);
  metricas.dibujos++;
  metricas.ruta = 'campo';
}
