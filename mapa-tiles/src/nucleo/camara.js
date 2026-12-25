// Cámara 2D sin DOM: posición, zoom, límites, inercia y conversión pantalla <-> mundo.
// Contrato en PLAN_MAPA_TILES.md, sección 5.5.
import { ErrorMapaTiles } from './errores.js';

/** Decaimiento exponencial de la inercia, en 1/s. */
const DECAIMIENTO = 5;
/** Por debajo de esta velocidad (px CSS por segundo) la inercia se detiene. */
const VELOCIDAD_MINIMA = 4;
/** A menos de esta distancia del objetivo (px CSS) `seguir` llega de una vez, para no redibujar sin fin. */
const DISTANCIA_LLEGADA = 0.01;

// Posiciones del estado interno. Va en un Float64Array para que escribir decimales no asigne memoria.
const VX = 0, VY = 1, X = 2, Y = 3, ZOOM = 4, ANCHO = 5, ALTO = 6, DPR = 7, PIXEL = 8, TAMANO_ESTADO = 9;

function invalida(mensaje) {
  return new ErrorMapaTiles('OPCION_INVALIDA', mensaje);
}

class Camara {
  constructor(x, y, zoom, zoomMinimo, zoomMaximo, limites, pixelPerfecto) {
    this.x = x;
    this.y = y;
    this.zoom = zoom;
    this.zoomMinimo = zoomMinimo;
    this.zoomMaximo = zoomMaximo;
    this.limites = limites;
    this.pixelPerfecto = pixelPerfecto;
    this.ancho = 0;
    this.alto = 0;
    this.dpr = 1;
    this.version = 0;
    this.vista = new Float64Array(4);
    this._versionInformada = 0;
    this._estado = new Float64Array(TAMANO_ESTADO).fill(NaN);
    this._estado[VX] = 0;
    this._estado[VY] = 0;
    this._aplicar();
  }

  /** Medidas del lienzo en px CSS y densidad de píxeles. El centro de la vista se conserva (salvo límites). */
  fijarMedidas(ancho, alto, dpr) {
    if (!(ancho >= 0 && ancho < Infinity)) throw invalida(`ancho debe ser un número finito mayor o igual a 0: ${ancho}`);
    if (!(alto >= 0 && alto < Infinity)) throw invalida(`alto debe ser un número finito mayor o igual a 0: ${alto}`);
    if (!(dpr > 0 && dpr < Infinity)) throw invalida(`dpr debe ser un número finito mayor que 0: ${dpr}`);
    this.ancho = ancho;
    this.alto = alto;
    this.dpr = dpr;
    this._aplicar();
  }

  /** Centra la vista en un punto del mundo. */
  irA(x, y) {
    this.x = x;
    this.y = y;
    this._aplicar();
  }

  /** Arrastra el mapa en px CSS: positivo lo lleva a la derecha y abajo, así que el centro va al revés. Cancela la inercia. */
  mover(dx, dy) {
    this._estado[VX] = 0;
    this._estado[VY] = 0;
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this._aplicar();
  }

  /** Multiplica el zoom sin mover el punto de mundo que está bajo (px, py), salvo que un límite lo impida. Cancela la inercia. */
  zoomEn(factor, px, py) {
    if (!(factor > 0)) throw invalida(`factor de zoom debe ser mayor que 0: ${factor}`);
    this._estado[VX] = 0;
    this._estado[VY] = 0;
    const dx = px - this.ancho / 2, dy = py - this.alto / 2;
    const mundoX = this.x + dx / this.zoom, mundoY = this.y + dy / this.zoom;
    this.zoom = Math.min(this.zoomMaximo, Math.max(this.zoomMinimo, this.zoom * factor));
    this.x = mundoX - dx / this.zoom;
    this.y = mundoY - dy / this.zoom;
    this._aplicar();
  }

  /** Lanza la inercia, en px CSS por segundo y con el mismo signo que `mover`. Reemplaza la velocidad anterior. */
  impulsar(vx, vy) {
    const quieta = vx * vx + vy * vy < VELOCIDAD_MINIMA * VELOCIDAD_MINIMA;
    this._estado[VX] = quieta ? 0 : vx;
    this._estado[VY] = quieta ? 0 : vy;
  }

  /**
   * Acerca la vista a un punto del mundo; llamar en cada cuadro.
   * @param {number} dt  segundos
   * @param {number} [suavizado]  mayor es más rápido; Infinity va directo
   * @param {number} [zonaAncho]  ancho de la zona muerta centrada en la vista, en px de mundo
   * @param {number} [zonaAlto]  alto de la zona muerta, en px de mundo
   */
  seguir(x, y, dt, suavizado = 8, zonaAncho = 0, zonaAlto = 0) {
    let k = 1;
    if (suavizado !== Infinity) {
      if (!(dt > 0)) return;
      k = 1 - Math.exp(-suavizado * dt);
    }
    // Lo que falta recorrer: la parte de la distancia que sale de la zona muerta.
    let dx = x - this.x, dy = y - this.y;
    const mitadX = zonaAncho / 2, mitadY = zonaAlto / 2;
    dx = dx > mitadX ? dx - mitadX : dx < -mitadX ? dx + mitadX : 0;
    dy = dy > mitadY ? dy - mitadY : dy < -mitadY ? dy + mitadY : 0;
    this.x += Math.abs(dx) * this.zoom < DISTANCIA_LLEGADA ? dx : dx * k;
    this.y += Math.abs(dy) * this.zoom < DISTANCIA_LLEGADA ? dy : dy * k;
    this._aplicar();
  }

  /**
   * Aplica inercia y límites, incluidos los campos asignados a mano.
   * @param {number} dt  segundos
   * @returns {boolean} true si la cámara cambió desde la llamada anterior (también por `mover`, `irA`, etc.)
   */
  actualizar(dt) {
    const e = this._estado;
    if (dt > 0 && (e[VX] !== 0 || e[VY] !== 0)) {
      // Integral exacta de la velocidad: el recorrido no depende de los cuadros por segundo.
      const resto = Math.exp(-dt * DECAIMIENTO);
      const avance = (1 - resto) / (DECAIMIENTO * this.zoom);
      this.x -= e[VX] * avance;
      this.y -= e[VY] * avance;
      e[VX] *= resto;
      e[VY] *= resto;
      if (e[VX] * e[VX] + e[VY] * e[VY] < VELOCIDAD_MINIMA * VELOCIDAD_MINIMA) {
        e[VX] = 0;
        e[VY] = 0;
      }
    }
    this._aplicar();
    const cambio = this.version !== this._versionInformada;
    this._versionInformada = this.version;
    return cambio;
  }

  /** Escribe en `salida` el punto de mundo bajo (px, py), para una capa o para parallax 1. */
  pantallaAMundo(px, py, salida, capa = null) {
    let x0 = this.x - this.ancho / (2 * this.zoom), y0 = this.y - this.alto / (2 * this.zoom);
    if (capa !== null) {
      x0 = this.x * capa.parallaxX - this.ancho / (2 * this.zoom) - capa.desplazamientoX;
      y0 = this.y * capa.parallaxY - this.alto / (2 * this.zoom) - capa.desplazamientoY;
    }
    salida[0] = x0 + px / this.zoom;
    salida[1] = y0 + py / this.zoom;
  }

  /** Escribe en `salida` la posición en pantalla (px CSS) de un punto del mundo. */
  mundoAPantalla(x, y, salida, capa = null) {
    let x0 = this.x - this.ancho / (2 * this.zoom), y0 = this.y - this.alto / (2 * this.zoom);
    if (capa !== null) {
      x0 = this.x * capa.parallaxX - this.ancho / (2 * this.zoom) - capa.desplazamientoX;
      y0 = this.y * capa.parallaxY - this.alto / (2 * this.zoom) - capa.desplazamientoY;
    }
    salida[0] = (x - x0) * this.zoom;
    salida[1] = (y - y0) * this.zoom;
  }

  /** Limita zoom y centro, y si algo cambió recalcula `vista` y sube `version`. */
  _aplicar() {
    const e = this._estado;
    if (this.zoom < this.zoomMinimo) this.zoom = this.zoomMinimo;
    if (this.zoom > this.zoomMaximo) this.zoom = this.zoomMaximo;
    const mitadX = this.ancho / (2 * this.zoom), mitadY = this.alto / (2 * this.zoom);
    const l = this.limites;
    if (l !== null) {
      // Si la vista no entra en los límites, el mapa queda centrado en ese eje.
      const x = l.x1 - l.x0 <= 2 * mitadX ? (l.x0 + l.x1) / 2 : Math.min(l.x1 - mitadX, Math.max(l.x0 + mitadX, this.x));
      const y = l.y1 - l.y0 <= 2 * mitadY ? (l.y0 + l.y1) / 2 : Math.min(l.y1 - mitadY, Math.max(l.y0 + mitadY, this.y));
      if (x !== this.x) {
        this.x = x;
        e[VX] = 0;
      }
      if (y !== this.y) {
        this.y = y;
        e[VY] = 0;
      }
    }
    const pixel = this.pixelPerfecto ? 1 : 0;
    if (e[X] === this.x && e[Y] === this.y && e[ZOOM] === this.zoom && e[ANCHO] === this.ancho
      && e[ALTO] === this.alto && e[DPR] === this.dpr && e[PIXEL] === pixel) return;
    e[X] = this.x;
    e[Y] = this.y;
    e[ZOOM] = this.zoom;
    e[ANCHO] = this.ancho;
    e[ALTO] = this.alto;
    e[DPR] = this.dpr;
    e[PIXEL] = pixel;
    this.vista[0] = this.x - mitadX;
    this.vista[1] = this.y - mitadY;
    this.vista[2] = this.x + mitadX;
    this.vista[3] = this.y + mitadY;
    this.version++;
  }
}

/**
 * @param {Object} [opciones]
 * @param {number} [opciones.x]  centro de la vista, en px de mundo
 * @param {number} [opciones.y]
 * @param {number} [opciones.zoom]  px CSS por px de mundo
 * @param {number} [opciones.zoomMinimo]
 * @param {number} [opciones.zoomMaximo]
 * @param {{x0:number,y0:number,x1:number,y1:number}|null} [opciones.limites]  en px de mundo
 * @param {boolean} [opciones.pixelPerfecto]  redondea el origen de cada capa a píxeles de dispositivo
 * @returns {Object} Camara: { x, y, zoom, zoomMinimo, zoomMaximo, limites, pixelPerfecto, ancho, alto, dpr, version, vista,
 *   fijarMedidas, mover, irA, zoomEn, impulsar, seguir, actualizar, pantallaAMundo, mundoAPantalla }
 */
export function crearCamara({ x = 0, y = 0, zoom = 1, zoomMinimo = 0.25, zoomMaximo = 8, limites = null, pixelPerfecto = true } = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw invalida(`x e y deben ser números finitos: ${x}, ${y}`);
  if (!(zoom > 0 && zoom < Infinity)) throw invalida(`zoom debe ser un número finito mayor que 0: ${zoom}`);
  if (!(zoomMinimo > 0 && zoomMaximo >= zoomMinimo)) {
    throw invalida(`se requiere 0 < zoomMinimo <= zoomMaximo: ${zoomMinimo}, ${zoomMaximo}`);
  }
  if (limites !== null && !(limites.x1 >= limites.x0 && limites.y1 >= limites.y0)) {
    throw invalida(`limites debe ser { x0, y0, x1, y1 } con x1 >= x0 e y1 >= y0: ${JSON.stringify(limites)}`);
  }
  return new Camara(x, y, zoom, zoomMinimo, zoomMaximo, limites, pixelPerfecto);
}
