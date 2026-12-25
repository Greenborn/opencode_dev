// Pasada de sprites (PLAN_MAPA_TILES.md, 5.7, 5.9 y tarea T16). Todo lo que corre en `dibujar` no asigna memoria,
// salvo al crecer la capacidad.
import { BITS_CHUNK, MASCARA_CHUNK, MASCARA_ID, VOLTEO_D, VOLTEO_H, VOLTEO_V } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';
import { UNIDAD_ATLAS, UNIDAD_MARCOS } from '../webgl2/atlas-gpu.js';
import { SHADERS_SPRITES } from './shaders.js';

const BYTES = 24;            // por instancia
const BUFFERS = 3;

// Banderas del registro de instancia: las de volteo del lote y una propia para la diagonal de los tiles.
const H = 4, V = 8, D = 16;

// Posiciones de `t`: valores del sprite o tile que se está escribiendo y del cuadro. Van en un Float64Array
// para que pasarlos entre funciones no asigne memoria.
const PX = 0, PY = 1, ESCALA = 2, ROTACION = 3, ANCHO = 4, ALTO = 5, OX = 6, OY = 7, PIXELES = 8, TAMANO_T = 9;

// Posiciones de `previos`: lo que se usó para armar el último buffer.
const LOTE = 0, CAMARA = 1, CAMARA_X = 2, CAMARA_Y = 3, ANCHO_D = 4, ALTO_D = 5, ESCALA_D = 6, MAPA = 7,
  ANIMADOR = 8, TAMANO_PREVIOS = 9;

const invalida = mensaje => new ErrorMapaTiles('OPCION_INVALIDA', `pasadaSprites: ${mensaje}`);
const otroAtlas = capa => invalida(`la capa "${capa.nombre}" usa otro atlas que la pasada`);

/**
 * Dibuja un lote en un solo draw call. Con `capaOrdenada` intercala los tiles visibles de esa capa por profundidad:
 * la clave de un tile es la `y` de la base de su celda (más el desplazamiento de la capa) y ante empate va primero.
 *
 * El volteo refleja la imagen dentro de su rectángulo y la rotación gira alrededor del punto de apoyo.
 * Quien escribe los arreglos del lote sube `lote.version`; quien cambia campos de la capa sube `mapa.version`.
 * No implementa `dibujar2D`.
 * @param {Object} opciones
 * @param {Object} opciones.lote  de `crearLoteSprites`
 * @param {Object} opciones.atlas  atlas de los marcos del lote (y de la capa ordenada)
 * @param {number} opciones.orden  relativo a `Capa.orden`
 * @param {Object|null} [opciones.capaOrdenada]  Capa del mapa con `ordenada: true`, que use el mismo atlas
 * @returns {Object} Pasada (5.7): { orden, iniciar, dibujar, perder, destruir }
 */
export function pasadaSprites({ lote, atlas, orden, capaOrdenada = null }) {
  if (typeof lote?.ordenar !== 'function' || !atlas?.marcos || !Number.isFinite(orden)) {
    throw invalida(`lote, atlas u orden inválido (${lote}, ${atlas}, ${orden})`);
  }
  if (capaOrdenada !== null) {
    if (!Number.isInteger(capaOrdenada.indice) || capaOrdenada.ordenada !== true) {
      throw invalida(`capaOrdenada necesita ordenada: true (${capaOrdenada.nombre})`);
    }
    if (capaOrdenada.atlas !== null && capaOrdenada.atlas !== atlas) throw otroAtlas(capaOrdenada);
  }

  const t = new Float64Array(TAMANO_T);
  const previos = new Float64Array(TAMANO_PREVIOS).fill(NaN);
  const tinte = new Uint32Array(1);
  const rango = new Int32Array(4), tile = new Int32Array(2), mundo = new Float64Array(2);
  const buffers = [null, null, null], vaos = [null, null, null], tamanos = [0, 0, 0];
  let motor = null, programa = null;
  let capacidad = 0, datos = null, f32 = null, u16 = null, u32 = null;
  let cantidad = 0, actual = 0;

  function reservar(necesarias) {
    let nueva = capacidad > 0 ? capacidad : lote.x.length;
    while (nueva < necesarias) nueva *= 2;
    capacidad = nueva;
    const memoria = new ArrayBuffer(nueva * BYTES);
    datos = new Uint8Array(memoria);
    f32 = new Float32Array(memoria);
    u16 = new Uint16Array(memoria);
    u32 = new Uint32Array(memoria);
  }

  /** Agrega al buffer lo descrito en `t` y `tinte`, si toca la vista. */
  function escribir(marco, banderas) {
    if (marco >= atlas.cantidadMarcos) return;
    const marcos = atlas.marcos, m = marco * 8;
    const ancho = marcos[m + 2], alto = marcos[m + 3];
    if (ancho === 0) return;   // el marco 0 es vacío
    const escala = t[ESCALA], px = t[PX], py = t[PY];
    const x0 = marcos[m + 5] * escala, x1 = x0 + ancho * escala;
    const y0 = marcos[m + 6] * escala, y1 = y0 + alto * escala;
    if (t[ROTACION] === 0) {
      if (px + Math.max(x0, x1) <= 0 || px + Math.min(x0, x1) >= t[ANCHO]
        || py + Math.max(y0, y1) <= 0 || py + Math.min(y0, y1) >= t[ALTO]) return;
    } else {
      // Girado: basta el círculo que pasa por la esquina más lejana del apoyo.
      const radio = Math.sqrt(Math.max(x0 * x0, x1 * x1) + Math.max(y0 * y0, y1 * y1));
      if (px + radio <= 0 || px - radio >= t[ANCHO] || py + radio <= 0 || py - radio >= t[ALTO]) return;
    }
    const f = cantidad * 6, s = cantidad * 12;
    f32[f] = px;
    f32[f + 1] = py;
    u16[s + 4] = marco;
    u16[s + 5] = banderas;
    f32[f + 3] = escala;
    f32[f + 4] = t[ROTACION];
    u32[f + 5] = tinte[0];
    cantidad++;
  }

  function escribirSprite(id) {
    let dx = lote.x[id] - t[OX], dy = lote.y[id] - t[OY];
    const pixeles = t[PIXELES];
    if (pixeles !== 0) {
      dx = Math.round(dx * pixeles) / pixeles;
      dy = Math.round(dy * pixeles) / pixeles;
    }
    t[PX] = dx;
    t[PY] = dy;
    t[ESCALA] = lote.escala[id];
    t[ROTACION] = lote.rotacion[id];
    tinte[0] = lote.tinte[id];
    escribir(lote.marco[id], lote.banderas[id] & (H | V));
  }

  /** Recorre la capa ordenada en orden de instancias y la mezcla con los sprites. @returns {number} sprites usados */
  function mezclarCapa(cuadro, capa, visibles) {
    const { mapa, camara, escala } = cuadro;
    const proyeccion = mapa.proyeccion, almacen = mapa.almacen;
    const x0 = camara.x * capa.parallaxX - camara.ancho / (2 * camara.zoom) - capa.desplazamientoX;
    const y0 = camara.y * capa.parallaxY - camara.alto / (2 * camara.zoom) - capa.desplazamientoY;
    const cajaX = atlas.anclaX;
    const cajaY = atlas.anclaY === null ? proyeccion.altoTile - atlas.altoTile : atlas.anclaY;
    proyeccion.rangoVisible(x0, y0, x0 + cuadro.ancho / escala, y0 + cuadro.alto / escala,
      cajaX, cajaY, atlas.anchoTile, atlas.altoTile, rango);
    const columnas = rango[2], filas = rango[3];
    if (columnas * filas === 0) return 0;
    if (visibles + columnas * filas > capacidad) reservar(visibles + columnas * filas);

    proyeccion.tileAMundo(rango[0], rango[1], mundo);
    let dx = mundo[0] - x0, dy = mundo[1] - y0;
    if (camara.pixelPerfecto) {
      dx = Math.round(dx * escala) / escala;
      dy = Math.round(dy * escala) / escala;
    }
    const base = mundo[1] + proyeccion.altoTile + capa.desplazamientoY;
    const alfa = Math.round(capa.opacidad * 255), color = capa.tinte;
    const tintado = ((alfa << 24) | ((color & 255) << 16) | (color & 0xff00) | ((color >> 16) & 255)) >>> 0;
    const animador = cuadro.animador;
    const orden = lote.orden, claves = lote.claveY, marcos = atlas.marcos;
    const A = proyeccion.A, B = proyeccion.B, C = proyeccion.C;
    let siguiente = 0, ultimoCx = 0, ultimoCy = 0, i = -1, buscado = false;

    for (let f = 0; f < filas; f++) {
      // Las claves no decrecen con la fila: los sprites de detrás van antes de toda la fila.
      const clave = Math.fround(base + f * C);
      while (siguiente < visibles && claves[orden[siguiente]] < clave) escribirSprite(orden[siguiente++]);
      for (let c = 0; c < columnas; c++) {
        proyeccion.tileDeInstancia(rango[0], rango[1], c, f, tile);
        const tx = tile[0], ty = tile[1];
        const cx = tx >> BITS_CHUNK, cy = ty >> BITS_CHUNK;
        if (!buscado || cx !== ultimoCx || cy !== ultimoCy) {
          i = almacen.buscar(capa.indice, cx, cy);
          ultimoCx = cx;
          ultimoCy = cy;
          buscado = true;
        }
        if (i < 0) continue;
        const celda = almacen.paginas[i >> 6][almacen.desplazamiento(i) + ((ty & MASCARA_CHUNK) << BITS_CHUNK) + (tx & MASCARA_CHUNK)];
        let id = celda & MASCARA_ID;
        if (animador !== null) id = animador.tabla[id];
        if (id === 0) continue;
        // El apoyo es tal que, sumado el ancla del marco, la imagen cae donde la dibujaría el shader de capa.
        t[PX] = dx + c * A + (f & 1) * B + cajaX - marcos[id * 8 + 5];
        t[PY] = dy + f * C + cajaY - marcos[id * 8 + 6];
        t[ESCALA] = 1;
        t[ROTACION] = 0;
        tinte[0] = tintado;
        escribir(id, ((celda & VOLTEO_H) !== 0 ? H : 0) | ((celda & VOLTEO_V) !== 0 ? V : 0) | ((celda & VOLTEO_D) !== 0 ? D : 0));
      }
    }
    return siguiente;
  }

  /** Rearma los datos de instancia y los sube al siguiente buffer. */
  function armar(cuadro) {
    const { gl, estado } = motor;
    const { camara, escala } = cuadro;
    const capa = capaOrdenada !== null && capaOrdenada.visible && capaOrdenada.opacidad > 0 ? capaOrdenada : null;
    if (capa !== null && capa.atlas === null && cuadro.atlas !== atlas) {
      throw otroAtlas(capa);
    }
    t[ANCHO] = cuadro.ancho / escala;
    t[ALTO] = cuadro.alto / escala;
    t[OX] = camara.x - camara.ancho / (2 * camara.zoom);
    t[OY] = camara.y - camara.alto / (2 * camara.zoom);
    t[PIXELES] = camara.pixelPerfecto ? escala : 0;

    const visibles = lote.ordenar();
    cantidad = 0;
    let siguiente = capa === null ? 0 : mezclarCapa(cuadro, capa, visibles);
    const orden = lote.orden;
    while (siguiente < visibles) escribirSprite(orden[siguiente++]);

    if (cantidad === 0) return;
    actual = actual === BUFFERS - 1 ? 0 : actual + 1;
    estado.buffer(buffers[actual]);
    if (tamanos[actual] < datos.length) {
      tamanos[actual] = datos.length;
      gl.bufferData(gl.ARRAY_BUFFER, datos.length, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, datos, 0, cantidad * BYTES);
  }

  /** ¿Cambió algo desde el último armado? Guarda los valores nuevos. */
  function cambio(cuadro) {
    const { camara, mapa, animador } = cuadro;
    const versionMapa = capaOrdenada === null ? 0 : mapa.version;
    const versionAnimador = capaOrdenada === null || animador === null ? 0 : animador.version;
    if (previos[LOTE] === lote.version && previos[CAMARA] === camara.version && previos[CAMARA_X] === camara.x
      && previos[CAMARA_Y] === camara.y && previos[ANCHO_D] === cuadro.ancho && previos[ALTO_D] === cuadro.alto
      && previos[ESCALA_D] === cuadro.escala && previos[MAPA] === versionMapa && previos[ANIMADOR] === versionAnimador) {
      return false;
    }
    previos[LOTE] = lote.version;
    previos[CAMARA] = camara.version;
    previos[CAMARA_X] = camara.x;
    previos[CAMARA_Y] = camara.y;
    previos[ANCHO_D] = cuadro.ancho;
    previos[ALTO_D] = cuadro.alto;
    previos[ESCALA_D] = cuadro.escala;
    previos[MAPA] = versionMapa;
    previos[ANIMADOR] = versionAnimador;
    return true;
  }

  function perder() {
    motor = programa = null;
    for (let k = 0; k < BUFFERS; k++) {
      buffers[k] = vaos[k] = null;
      tamanos[k] = 0;
    }
    previos.fill(NaN);
    cantidad = 0;
  }

  return {
    orden,

    iniciar(nuevoMotor) {
      perder();
      motor = nuevoMotor;
      const { gl, estado, programas } = motor;
      motor.atlasGpu(atlas);   // acá, para que la subida ocurra antes del primer draw call
      programas.registrar('sprites', SHADERS_SPRITES);
      programa = programas.obtener('sprites', {});
      estado.usar(programa.programa);
      gl.uniform1i(programa.u.uAtlas, UNIDAD_ATLAS);
      gl.uniform1i(programa.u.uMarcos, UNIDAD_MARCOS);
      for (let k = 0; k < BUFFERS; k++) {
        buffers[k] = gl.createBuffer();
        vaos[k] = gl.createVertexArray();
        estado.vao(vaos[k]);
        estado.buffer(buffers[k]);
        for (let a = 0; a < 5; a++) {
          gl.enableVertexAttribArray(a);
          gl.vertexAttribDivisor(a, 1);
        }
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, BYTES, 0);
        gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_SHORT, BYTES, 8);
        gl.vertexAttribPointer(2, 1, gl.FLOAT, false, BYTES, 12);
        gl.vertexAttribPointer(3, 1, gl.FLOAT, false, BYTES, 16);
        gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, BYTES, 20);
      }
      if (capacidad === 0) reservar(lote.x.length);
    },

    dibujar(cuadro) {
      if (cambio(cuadro)) armar(cuadro);
      if (cantidad === 0) return;
      const { gl, estado } = motor;
      const gpu = motor.atlasGpu(atlas), plan = atlas.plan, u = programa.u, escala = cuadro.escala;
      estado.usar(programa.programa);
      estado.vao(vaos[actual]);
      estado.enlazar(UNIDAD_ATLAS, gl.TEXTURE_2D_ARRAY, gpu.textura);
      estado.enlazar(UNIDAD_MARCOS, gl.TEXTURE_2D, gpu.texturaMarcos);
      estado.mezcla(true);
      // Sin caché: varias pasadas comparten el programa.
      gl.uniform2f(u.uVista, 2 * escala / cuadro.ancho, -2 * escala / cuadro.alto);
      gl.uniform1f(u.uEscala, escala);
      gl.uniform1f(u.uNivelesMip, plan.nivelesMip);
      gl.uniform2f(u.uPagina, 1 / plan.anchoPagina, 1 / plan.altoPagina);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cantidad);
      cuadro.metricas.dibujos++;
      cuadro.metricas.instancias += cantidad;
    },

    perder,

    destruir() {
      if (motor !== null) {
        for (let k = 0; k < BUFFERS; k++) {
          motor.gl.deleteVertexArray(vaos[k]);
          motor.gl.deleteBuffer(buffers[k]);
        }
      }
      perder();
    },
  };
}
