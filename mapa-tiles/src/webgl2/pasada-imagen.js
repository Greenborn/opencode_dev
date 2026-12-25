// Fondo de una imagen: un quad con parallax y repetición opcional (PLAN_MAPA_TILES.md, 5.7 y T18).
import { ErrorMapaTiles } from '../nucleo/errores.js';
import { fijarMuestreo, prepararSubida } from './atlas-gpu.js';

const UNIDAD_IMAGEN = 6;

const invalida = mensaje => new ErrorMapaTiles('OPCION_INVALIDA', `pasadaImagen: ${mensaje}`);

/**
 * Fondo de una imagen con parallax y repetición opcional en cada eje. Un texel mide un px de mundo.
 * La imagen no se libera: se vuelve a subir si se pierde el contexto.
 * @param {Object} opciones
 * @param {ImageBitmap|HTMLImageElement|HTMLCanvasElement|OffscreenCanvas} opciones.imagen  ya cargada
 * @param {number} opciones.orden  relativo a `Capa.orden`
 * @param {number} [opciones.x]  esquina superior izquierda, en px de mundo
 * @param {number} [opciones.y]
 * @param {number} [opciones.parallaxX]
 * @param {number} [opciones.parallaxY]
 * @param {boolean} [opciones.repetirX]
 * @param {boolean} [opciones.repetirY]
 * @param {number} [opciones.opacidad]  0 a 1
 * @param {'lineal'|'cercano'} [opciones.filtro]
 * @returns {Object} Pasada (5.7)
 */
export function pasadaImagen({ imagen, orden, x = 0, y = 0, parallaxX = 1, parallaxY = 1, repetirX = false, repetirY = false, opacidad = 1, filtro = 'lineal' }) {
  if (typeof imagen !== 'object' || imagen === null) throw invalida(`falta la imagen (${imagen})`);
  // Un elemento <img> puede tener `width` distinto de su tamaño real.
  const anchoImagen = 'naturalWidth' in imagen ? imagen.naturalWidth : imagen.width;
  const altoImagen = 'naturalHeight' in imagen ? imagen.naturalHeight : imagen.height;
  if (!Number.isInteger(anchoImagen) || !Number.isInteger(altoImagen) || anchoImagen < 1 || altoImagen < 1) {
    throw new ErrorMapaTiles('IMAGEN_NO_CARGADA', `pasadaImagen: la imagen no está cargada (${anchoImagen} x ${altoImagen})`);
  }
  for (const [campo, valor] of Object.entries({ orden, x, y, parallaxX, parallaxY, opacidad })) {
    if (!Number.isFinite(valor)) throw invalida(`${campo} debe ser un número finito (${valor})`);
  }
  if (opacidad < 0 || opacidad > 1) throw invalida(`opacidad fuera de 0 a 1 (${opacidad})`);
  if (filtro !== 'lineal' && filtro !== 'cercano') throw invalida(`filtro desconocido (${filtro})`);
  const enX = !!repetirX, enY = !!repetirY;

  let gl = null, estado = null, programa = null, u = null, textura = null, vao = null;

  return {
    orden,

    iniciar(motor) {
      gl = motor.gl;
      estado = motor.estado;
      const maximo = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      if (anchoImagen > maximo || altoImagen > maximo) {
        throw invalida(`la imagen (${anchoImagen} x ${altoImagen}) supera el máximo del equipo (${maximo})`);
      }
      const variante = motor.programas.obtener('imagen', {});
      programa = variante.programa;
      u = variante.u;
      estado.usar(programa);
      gl.uniform1i(u.uImagen, UNIDAD_IMAGEN);
      vao = gl.createVertexArray();

      textura = gl.createTexture();
      estado.textura(UNIDAD_IMAGEN, gl.TEXTURE_2D, textura);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, anchoImagen, altoImagen);
      const muestreo = filtro === 'lineal' ? gl.LINEAR : gl.NEAREST;
      fijarMuestreo(gl, gl.TEXTURE_2D, muestreo, muestreo);
      // REPEAT evita la costura del filtrado lineal entre una repetición y la siguiente.
      if (enX) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      if (enY) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      // Los ImageBitmap (los únicos con `close`) ya vienen premultiplicados.
      prepararSubida(gl, 4, typeof imagen.close !== 'function');
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, anchoImagen, altoImagen, gl.RGBA, gl.UNSIGNED_BYTE, imagen);
    },

    dibujar(cuadro) {
      if (textura === null || opacidad === 0) return;
      const { camara, ancho, alto, escala } = cuadro;
      // Esquina de la imagen en px de dispositivo.
      let px = (x - (camara.x * parallaxX - camara.ancho / (2 * camara.zoom))) * escala;
      let py = (y - (camara.y * parallaxY - camara.alto / (2 * camara.zoom))) * escala;
      if (camara.pixelPerfecto) {
        px = Math.round(px);
        py = Math.round(py);
      }
      const w = anchoImagen * escala, h = altoImagen * escala;
      const izquierda = enX ? 0 : Math.max(0, px), derecha = enX ? ancho : Math.min(ancho, px + w);
      const arriba = enY ? 0 : Math.max(0, py), abajo = enY ? alto : Math.min(alto, py + h);
      if (izquierda >= derecha || arriba >= abajo) return;

      let u0 = (izquierda - px) / w, u1 = (derecha - px) / w;
      let v0 = (arriba - py) / h, v1 = (abajo - py) / h;
      // Las vueltas enteras se descuentan en doble precisión: lejos del origen no se pierde precisión.
      if (enX) {
        const vueltas = Math.floor(u0);
        u0 -= vueltas;
        u1 -= vueltas;
      }
      if (enY) {
        const vueltas = Math.floor(v0);
        v0 -= vueltas;
        v1 -= vueltas;
      }

      estado.usar(programa);
      estado.vao(vao);
      estado.enlazar(UNIDAD_IMAGEN, gl.TEXTURE_2D, textura);
      estado.mezcla(true);
      gl.uniform4f(u.uRect, 2 * izquierda / ancho - 1, 1 - 2 * arriba / alto, 2 * derecha / ancho - 1, 1 - 2 * abajo / alto);
      gl.uniform4f(u.uCoordenadas, u0, v0, u1, v1);
      gl.uniform2f(u.uRepetir, enX ? 1 : 0, enY ? 1 : 0);
      gl.uniform1f(u.uOpacidad, opacidad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      cuadro.metricas.dibujos++;
    },

    perder() {
      gl = estado = programa = u = textura = vao = null;
    },

    destruir() {
      if (textura !== null) gl.deleteTexture(textura);
      if (vao !== null) gl.deleteVertexArray(vao);
      this.perder();
    },
  };
}
