// Escenas sintéticas. Tarea T03 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { plano, esfera, caja, trazar, textura } from './trazador.js';

/** Escenas disponibles. */
export const ESCENAS = /* @__PURE__ */ Object.freeze(['escalones', 'esferas', 'sinTextura']);

/** Variantes de la cámara derecha (giros y desplazamientos: tabla de 5.7). */
export const VARIANTES = /* @__PURE__ */ Object.freeze(['alineado', 'vertical', 'giro', 'mano', 'fuerte']);

const LINEA_BASE = 0.35;
const PIXELES_MAXIMOS = 4096 * 4096;

// Giro (rx, ry, rz en grados) y desplazamiento extra (y hacia abajo, z hacia adelante) de la cámara derecha.
const POSES = {
  alineado: [0, 0, 0, 0, 0],
  vertical: [0, 0, 0, 0.05, 0],
  giro: [0, 0, 2, 0, 0],
  mano: [1, -2, 1.5, 0.03, 0.03],
  fuerte: [-2, 3, 5, -0.06, 0.05],
};

function objetosDe(escena) {
  const fondo = plano(2, 8, [130, 140, 120]);
  const piso = plano(1, 1.4, [95, 115, 165]);
  if (escena === 'escalones') {
    return [fondo,
      caja([-1.25, 0.02, 3.6], [-0.3, 0.95, 4.2], [180, 80, 60]),
      caja([-0.25, -1.1, 5], [0.85, 0.25, 5.6], [70, 165, 80]),
      caja([1.05, -0.25, 6], [2.25, 1.35, 6.6], [185, 170, 60])];
  }
  if (escena === 'esferas') {
    return [fondo, piso, esfera(-0.75, 0.55, 4, 0.7, [180, 80, 60]), esfera(0.85, 0.3, 5, 0.85, [185, 170, 60])];
  }
  return [fondo, piso,
    caja([-1.2, 0.02, 4.6], [0.15, 1.4, 5.4], [175, 115, 75], true),
    esfera(1.05, 0.7, 4.4, 0.65, [70, 165, 80])];
}

/** Rz·Ry·Rx por filas: la cámara derecha ve Xd = R·(X - C). */
function rotacion(rx, ry, rz) {
  const g = Math.PI / 180;
  const ca = Math.cos(rx * g), sa = Math.sin(rx * g), cb = Math.cos(ry * g), sb = Math.sin(ry * g), cc = Math.cos(rz * g), sc = Math.sin(rz * g);
  return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca];
}

/** Generador determinista (mulberry32), números en [0, 1). */
function crearAzar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Imagen vista desde `centro`, con 2 x 2 muestras por píxel. R lleva del mundo a la cámara. */
function dibujar(objetos, R, centro, ancho, alto, focalPx, exposicion, ruido, semillaTextura, azar) {
  const datos = new Uint8ClampedArray(4 * ancho * alto);
  const cx = (ancho - 1) / 2, cy = (alto - 1) / 2;
  const [ox, oy, oz] = centro;
  const hit = new Float64Array(2);
  let p = 0;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      let r = 0, g = 0, b = 0;
      for (let m = 0; m < 4; m++) {
        const u = (x + (m & 1 ? 0.25 : -0.25) - cx) / focalPx;
        const v = (y + (m & 2 ? 0.25 : -0.25) - cy) / focalPx;
        // Dirección en el mundo: R transpuesta por (u, v, 1).
        const dx = R[0] * u + R[3] * v + R[6], dy = R[1] * u + R[4] * v + R[7], dz = R[2] * u + R[5] * v + R[8];
        trazar(objetos, ox, oy, oz, dx, dy, dz, hit);
        if (hit[1] < 0) continue;
        const t = hit[0], o = objetos[hit[1]];
        const k = o.liso ? 1 : textura(ox + t * dx, oy + t * dy, oz + t * dz, semillaTextura);
        r += o.color[0] * k; g += o.color[1] * k; b += o.color[2] * k;
      }
      // Ruido de luminancia (Box-Muller): el mismo valor en los tres canales.
      const n = ruido * Math.sqrt(-2 * Math.log(1 - azar())) * Math.cos(2 * Math.PI * azar());
      datos[p] = r * exposicion / 4 + n;
      datos[p + 1] = g * exposicion / 4 + n;
      datos[p + 2] = b * exposicion / 4 + n;
      datos[p + 3] = 255;
      p += 4;
    }
  }
  return { ancho, alto, datos };
}

function validar(escena, variante, ancho, alto, semilla, ruido, exposicion) {
  const exigir = (cumple, mensaje, clave) => {
    if (!cumple) throw new ErrorProfundidad('OPCION_INVALIDA', `crearPar: ${mensaje}`, { clave });
  };
  exigir(ESCENAS.includes(escena), `escena desconocida: ${escena}`, 'escena');
  exigir(VARIANTES.includes(variante), `variante desconocida: ${variante}`, 'variante');
  const medidas = `medidas inválidas: ${ancho} x ${alto}`;
  exigir(Number.isInteger(ancho) && ancho >= 2, medidas, 'ancho');
  exigir(Number.isInteger(alto) && alto >= 2, medidas, 'alto');
  // El exceso de píxeles depende de los dos lados: se informa en `ancho`.
  exigir(ancho * alto <= PIXELES_MAXIMOS, medidas, 'ancho');
  exigir(Number.isInteger(semilla), 'semilla debe ser un entero', 'semilla');
  exigir(Number.isFinite(ruido) && ruido >= 0, 'ruido debe ser un número mayor o igual que 0', 'ruido');
  exigir(Number.isFinite(exposicion) && exposicion > 0, 'exposicion debe ser un número mayor que 0', 'exposicion');
}

/**
 * Línea base 0,35; focalPx = ancho.
 * @returns {{izquierda:import('../nucleo/mapas.js').ImagenRGBA, derecha:import('../nucleo/mapas.js').ImagenRGBA, focalPx:number, lineaBase:number,
 *   profundidad:import('../nucleo/mapas.js').Mapa, correspondenciaX:import('../nucleo/mapas.js').Mapa, correspondenciaY:import('../nucleo/mapas.js').Mapa, visible:import('../nucleo/mapas.js').Mascara}}
 *   ParSintetico: profundidad es la Z de la izquierda original; correspondencia, la posición de cada píxel izquierdo en la derecha original
 */
export function crearPar({ escena, variante = 'alineado', ancho = 640, alto = 480, semilla = 1, ruido = 2, exposicion = 1.08 } = {}) {
  validar(escena, variante, ancho, alto, semilla, ruido, exposicion);
  const objetos = objetosDe(escena);
  const [rx, ry, rz, ty, tz] = POSES[variante];
  const R = rotacion(rx, ry, rz), identidad = rotacion(0, 0, 0);
  const centro = [LINEA_BASE, ty, tz];
  const focalPx = ancho;
  const izquierda = dibujar(objetos, identidad, [0, 0, 0], ancho, alto, focalPx, 1, ruido, semilla, crearAzar(semilla * 2 + 1));
  const derecha = dibujar(objetos, R, centro, ancho, alto, focalPx, exposicion, ruido, semilla, crearAzar(semilla * 2 + 2));

  const total = ancho * alto, cx = (ancho - 1) / 2, cy = (alto - 1) / 2;
  const Z = new Float32Array(total).fill(NaN), mx = new Float32Array(total).fill(NaN), my = new Float32Array(total).fill(NaN);
  const visible = new Uint8Array(total);
  const hit = new Float64Array(2);
  for (let y = 0, i = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++, i++) {
      const u = (x - cx) / focalPx, v = (y - cy) / focalPx;
      trazar(objetos, 0, 0, 0, u, v, 1, hit);
      if (hit[1] < 0) continue;
      const z = hit[0];
      const px = u * z - centro[0], py = v * z - centro[1], pz = z - centro[2];
      const qz = R[6] * px + R[7] * py + R[8] * pz;
      const xd = focalPx * (R[0] * px + R[1] * py + R[2] * pz) / qz + cx;
      const yd = focalPx * (R[3] * px + R[4] * py + R[5] * pz) / qz + cy;
      Z[i] = z; mx[i] = xd; my[i] = yd;
      if (qz <= 0 || xd < 0 || xd > ancho - 1 || yd < 0 || yd > alto - 1) continue;
      // Oclusión real: el rayo desde la cámara derecha hacia el punto (t = 1) no corta nada antes.
      trazar(objetos, centro[0], centro[1], centro[2], px, py, pz, hit);
      if (hit[0] > 1 - 1e-6) visible[i] = 1;
    }
  }
  return {
    izquierda, derecha, focalPx, lineaBase: LINEA_BASE,
    profundidad: { ancho, alto, datos: Z },
    correspondenciaX: { ancho, alto, datos: mx },
    correspondenciaY: { ancho, alto, datos: my },
    visible: { ancho, alto, datos: visible },
  };
}
