// Descriptores BRIEF orientados. Tarea T04 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { validarPlano } from '../nucleo/imagen.js';
import { suavizarBinomial } from './esquinas.js';

const PARES = 256, SIGMA = 6, ACOTADO = 13, RADIO = 9, SEMILLA = 0x5eed;
let patronCalculado = null;

// 256 pares (x1, y1, x2, y2) gaussianos; se calcula una vez, en el primer uso (generador mulberry32).
function patron() {
  if (patronCalculado !== null) return patronCalculado;
  let a = SEMILLA;
  const azar = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const p = new Float64Array(4 * PARES);
  for (let i = 0; i < p.length; i++) {
    const g = SIGMA * Math.sqrt(-2 * Math.log(1 - azar())) * Math.cos(2 * Math.PI * azar());
    p[i] = Math.max(-ACOTADO, Math.min(ACOTADO, g));
  }
  patronCalculado = p;
  return p;
}

/**
 * Descriptores de 256 bits, orientados por el centroide de intensidad. Las lecturas que caen fuera de la imagen
 * (esquinas con un margen menor que 20) repiten el borde.
 * @param {import('../nucleo/mapas.js').ImagenGris} gris
 * @param {{cantidad:number, x:Float32Array, y:Float32Array}} esquinas
 * @returns {Uint32Array} 8 por esquina (256 bits)
 */
export function describir(gris, esquinas) {
  validarPlano(gris, 'gris', [Uint8Array]);
  if (esquinas === null || typeof esquinas !== 'object' || !esquinas.x || !esquinas.y) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'esquinas: se espera { cantidad, x, y }', { clave: 'esquinas' });
  }
  const { cantidad, x, y } = esquinas;
  if (!Number.isInteger(cantidad) || cantidad < 0 || cantidad > x.length || cantidad > y.length) {
    throw new ErrorProfundidad('OPCION_INVALIDA', 'esquinas.cantidad no coincide con las coordenadas', { clave: 'esquinas' });
  }
  const salida = new Uint32Array(8 * cantidad);
  if (cantidad === 0) return salida;
  const { ancho, alto } = gris;
  const s = suavizarBinomial(suavizarBinomial(gris.datos, ancho, alto), ancho, alto);
  const p = patron();
  const ux = ancho - 1, uy = alto - 1;
  const leer = (px, py) => {
    const xi = px < 0 ? 0 : px > ux ? ux : (px + 0.5) | 0;
    const yi = py < 0 ? 0 : py > uy ? uy : (py + 0.5) | 0;
    return s[yi * ancho + xi];
  };
  for (let k = 0; k < cantidad; k++) {
    const cx = x[k], cy = y[k];
    let m10 = 0, m01 = 0;
    for (let dy = -RADIO; dy <= RADIO; dy++) {
      for (let dx = -RADIO; dx <= RADIO; dx++) {
        if (dx * dx + dy * dy > RADIO * RADIO) continue;
        const v = leer(cx + dx, cy + dy);
        m10 += dx * v;
        m01 += dy * v;
      }
    }
    const norma = Math.sqrt(m10 * m10 + m01 * m01);
    const coseno = norma > 0 ? m10 / norma : 1, seno = norma > 0 ? m01 / norma : 0;
    for (let palabra = 0; palabra < 8; palabra++) {
      let bits = 0;
      for (let b = 0; b < 32; b++) {
        const q = 4 * (32 * palabra + b);
        const v1 = leer(cx + coseno * p[q] - seno * p[q + 1], cy + seno * p[q] + coseno * p[q + 1]);
        const v2 = leer(cx + coseno * p[q + 2] - seno * p[q + 3], cy + seno * p[q + 2] + coseno * p[q + 3]);
        if (v1 < v2) bits |= 1 << b;
      }
      salida[8 * k + palabra] = bits;
    }
  }
  return salida;
}
