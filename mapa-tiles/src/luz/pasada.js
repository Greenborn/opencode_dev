// Pasada de luz y niebla (PLAN_MAPA_TILES.md, 5.7 y T17). Corre en cada cuadro: sin asignaciones.
import { ID_MAXIMO } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';
import { UNIDAD_ATLAS } from '../webgl2/atlas-gpu.js';
import { SUAVE, TILE } from './shaders.js';

const UNIDAD_LUZ = 5;

const invalida = mensaje => new ErrorMapaTiles('OPCION_INVALIDA', `pasadaLuz: ${mensaje}`);

/**
 * Oscurece lo ya dibujado según el campo de luz, con parallax 1. modo 'suave' (proyecciones afines; con otra,
 * `dibujar` lanza OPCION_INVALIDA) o 'tile' (todas).
 *
 * Sube las filas sucias del campo y las vacía: un campo no se comparte entre renderizadores. Fuera de la ventana
 * del campo se repite la luz de su borde.
 *
 * @param {Object} opciones
 * @param {Object} opciones.campo  de `crearCampoLuz`
 * @param {number} opciones.orden
 * @param {'suave'|'tile'} [opciones.modo]
 * @param {number} [opciones.color]  color de la oscuridad, 0xRRGGBB
 * @param {number} [opciones.luzExplorado]  de 0 a 1: luz mínima de lo ya explorado
 * @param {number|null} [opciones.idForma]  obligatorio en 'tile': tile del atlas, blanco y con la forma de la celda
 * @returns {Object} Pasada (5.7)
 */
export function pasadaLuz({ campo, orden, modo = 'suave', color = 0x000000, luzExplorado = 0.35, idForma = null }) {
  if (!(campo?.datos instanceof Uint8Array)) throw invalida('falta "campo" (de crearCampoLuz)');
  if (!Number.isFinite(orden)) throw invalida(`orden debe ser un número (${orden})`);
  if (modo !== 'suave' && modo !== 'tile') throw invalida(`modo desconocido (${modo})`);
  if (!Number.isInteger(color) || color < 0 || color > 0xffffff) throw invalida(`color inválido (${color})`);
  if (!(luzExplorado >= 0 && luzExplorado <= 1)) throw invalida(`luzExplorado debe estar entre 0 y 1 (${luzExplorado})`);
  const porTile = modo === 'tile';
  if (porTile && !(Number.isInteger(idForma) && idForma >= 1 && idForma <= ID_MAXIMO)) {
    throw invalida(`el modo 'tile' requiere idForma, un id de tile de 1 a ${ID_MAXIMO} (${idForma})`);
  }

  const lado = campo.lado, mitad = lado >> 1, mascara = lado - 1;
  const rojo = ((color >> 16) & 255) / 255, verde = ((color >> 8) & 255) / 255, azul = (color & 255) / 255;
  const rango = new Int32Array(4), mundo = new Float64Array(2);
  let motor = null, textura = null, vao = null, variante = null;
  let completa = true, contada = false;

  function subir(gl) {
    let desde = campo.filaDesde, hasta = campo.filaHasta;
    if (completa) {
      desde = 0;
      hasta = lado;
    }
    if (desde >= hasta) return;
    motor.estado.textura(UNIDAD_LUZ, gl.TEXTURE_2D, textura);
    // Con un `gl` ajeno el desempaquetado puede venir cambiado.
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, desde, lado, hasta - desde, gl.RG, gl.UNSIGNED_BYTE, campo.datos, desde * lado * 2);
    campo.filaDesde = lado;
    campo.filaHasta = 0;
    completa = false;
  }

  function usarVariante(gl, proyeccion) {
    if (variante === null) {
      variante = porTile
        ? motor.programas.obtener('luzTile', { RECORRIDO: proyeccion.recorrido })
        : motor.programas.obtener('luzSuave', {});
      motor.estado.usar(variante.programa);
      gl.uniform1i(variante.u.uLuz, UNIDAD_LUZ);
      if (porTile) {
        gl.uniform1i(variante.u.uAtlas, UNIDAD_ATLAS);
        gl.uniform3f(variante.u.uMalla, proyeccion.A, proyeccion.B, proyeccion.C);
        gl.uniform1f(variante.u.uExplorado, luzExplorado);
      }
    }
    motor.estado.usar(variante.programa);
    return variante.u;
  }

  function suave(gl, cuadro) {
    const { camara, escala } = cuadro, proyeccion = cuadro.mapa.proyeccion;
    if (!proyeccion.afin) throw invalida(`el modo 'suave' no sirve con la proyección "${proyeccion.nombre}": usar modo 'tile'`);
    const u = usarVariante(gl, proyeccion), m = proyeccion.matrizInversa;
    let x0 = camara.x - camara.ancho / (2 * camara.zoom), y0 = camara.y - camara.alto / (2 * camara.zoom);
    if (camara.pixelPerfecto) {
      x0 = Math.round(x0 * escala) / escala;
      y0 = Math.round(y0 * escala) / escala;
    }
    // Relativo al centro de la ventana, en doble precisión: el shader no ve coordenadas grandes.
    const cx = campo.x0 + mitad, cy = campo.y0 + mitad;
    const ancho = cuadro.ancho / escala, alto = cuadro.alto / escala;
    gl.uniform2f(u.uOrigen, m[0] * x0 + m[1] * y0 - cx, m[2] * x0 + m[3] * y0 - cy);
    gl.uniform4f(u.uEjes, m[0] * ancho, m[2] * ancho, m[1] * alto, m[3] * alto);
    gl.uniform4f(u.uVentana, cx & mascara, cy & mascara, mitad - 0.5, 1 / lado);
    gl.uniform4f(u.uColor, rojo, verde, azul, luzExplorado);   // en 'suave', `a` es luzExplorado
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    cuadro.metricas.dibujos++;
  }

  function porTiles(gl, cuadro) {
    const { camara, escala, atlas } = cuadro, proyeccion = cuadro.mapa.proyeccion;
    if (idForma > atlas.cantidad) throw invalida(`idForma ${idForma} no está en el atlas (${atlas.cantidad} tiles)`);
    const x0 = camara.x - camara.ancho / (2 * camara.zoom), y0 = camara.y - camara.alto / (2 * camara.zoom);
    const cajaX = atlas.anclaX;
    const cajaY = atlas.anclaY === null ? proyeccion.altoTile - atlas.altoTile : atlas.anclaY;
    proyeccion.rangoVisible(x0, y0, x0 + cuadro.ancho / escala, y0 + cuadro.alto / escala,
      cajaX, cajaY, atlas.anchoTile, atlas.altoTile, rango);
    const instancias = rango[2] * rango[3];
    if (instancias === 0) return;

    const atlasGpu = motor.atlasGpu(atlas);
    const u = usarVariante(gl, proyeccion), plan = atlas.plan;
    motor.estado.enlazar(UNIDAD_ATLAS, gl.TEXTURE_2D_ARRAY, atlasGpu.textura);
    proyeccion.tileAMundo(rango[0], rango[1], mundo);
    let dx = mundo[0] - x0, dy = mundo[1] - y0;
    if (camara.pixelPerfecto) {   // el mismo redondeo que las capas
      dx = Math.round(dx * escala) / escala;
      dy = Math.round(dy * escala) / escala;
    }
    const n = idForma - 1;
    const columna = n & ((1 << plan.bitsColumnas) - 1), fila = (n >> plan.bitsColumnas) & ((1 << plan.bitsFilas) - 1);
    const lod = Math.min(plan.nivelesMip, Math.max(0, Math.floor(Math.log2(1 / escala) + 0.5)));
    gl.uniform3i(u.uRecorrido, rango[0], rango[1], rango[2]);
    gl.uniform3i(u.uVentana, campo.x0, campo.y0, mascara);
    gl.uniform4f(u.uVista, dx, dy, 2 * escala / cuadro.ancho, -2 * escala / cuadro.alto);
    gl.uniform4f(u.uImagen, cajaX, cajaY, atlas.anchoTile, atlas.altoTile);
    gl.uniform4f(u.uForma, columna * plan.pasoX, fila * plan.pasoY, n >> (plan.bitsColumnas + plan.bitsFilas), 0);
    gl.uniform4f(u.uPagina, 1 / plan.anchoPagina, 1 / plan.altoPagina, 0.5 * (1 << lod), lod);
    gl.uniform4f(u.uColor, rojo, verde, azul, 1);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, instancias);
    cuadro.metricas.dibujos++;
    cuadro.metricas.instancias += instancias;
  }

  function olvidar() {
    motor = textura = vao = variante = null;
    completa = true;
    contada = false;
  }

  return {
    orden,

    iniciar(nuevo) {
      olvidar();
      motor = nuevo;
      const { gl, estado, programas } = motor;
      programas.registrar(porTile ? 'luzTile' : 'luzSuave', porTile ? TILE : SUAVE);
      if (!porTile) programas.preparar('luzSuave', {});
      vao = gl.createVertexArray();
      textura = gl.createTexture();
      estado.textura(UNIDAD_LUZ, gl.TEXTURE_2D, textura);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, lado, lado);
      // Lado potencia de 2 y REPEAT: el filtrado cruza el borde toroidal sin costura.
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    },

    dibujar(cuadro) {
      if (motor === null) return;
      const { gl, estado } = motor;
      if (!contada) {
        contada = true;
        cuadro.metricas.bytesGpu += lado * lado * 2;
      }
      subir(gl);
      estado.vao(vao);
      estado.enlazar(UNIDAD_LUZ, gl.TEXTURE_2D, textura);
      estado.mezcla(true);
      if (porTile) porTiles(gl, cuadro);
      else suave(gl, cuadro);
    },

    perder: olvidar,

    destruir() {
      if (motor === null) return;
      motor.gl.deleteTexture(textura);
      motor.gl.deleteVertexArray(vao);
      olvidar();
    },
  };
}
