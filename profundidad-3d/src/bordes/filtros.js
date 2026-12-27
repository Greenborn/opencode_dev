// Suavizado y gradiente. Tarea T02 de PLAN_PROFUNDIDAD_3D.md.
import { ErrorProfundidad } from '../nucleo/errores.js';
import { crearMapa } from '../nucleo/mapas.js';
import { validarPlano } from '../nucleo/imagen.js';

const SIGMA_MAXIMO = 10; // el mismo tope que bordes.sigma en combinarOpciones

/**
 * Gaussiana separable con borde replicado; radio ceil(3·sigma); sigma 0 no suaviza.
 * @param {import('../nucleo/mapas.js').ImagenGris|import('../nucleo/mapas.js').Mapa} gris
 * @param {number} sigma entre 0 y 10
 * @returns {import('../nucleo/mapas.js').Mapa}
 * @throws {ErrorProfundidad} IMAGEN_INVALIDA u OPCION_INVALIDA
 */
export function suavizar(gris, sigma) {
  validarPlano(gris, 'gris', [Uint8Array, Float32Array]); // ImagenGris o Mapa
  if (!Number.isFinite(sigma) || sigma < 0 || sigma > SIGMA_MAXIMO) {
    throw new ErrorProfundidad('OPCION_INVALIDA', `sigma debe ser un número entre 0 y ${SIGMA_MAXIMO}`, { clave: 'sigma' });
  }
  const { ancho, alto, datos } = gris;
  const salida = crearMapa(ancho, alto, 0);
  const destino = salida.datos;
  if (sigma === 0) {
    destino.set(datos);
    return salida;
  }

  const radio = Math.ceil(3 * sigma);
  const nucleo = new Float64Array(radio + 1);
  let suma = 0;
  for (let k = 0; k <= radio; k++) {
    nucleo[k] = Math.exp(-(k * k) / (2 * sigma * sigma));
    suma += k === 0 ? nucleo[k] : 2 * nucleo[k];
  }
  for (let k = 0; k <= radio; k++) nucleo[k] /= suma;

  // Horizontal: cada fila se copia con los extremos replicados, así el bucle interno no recorta índices.
  const horizontal = new Float32Array(ancho * alto);
  const fila = new Float64Array(ancho + 2 * radio);
  for (let y = 0; y < alto; y++) {
    const base = y * ancho;
    for (let x = 0; x < radio; x++) {
      fila[x] = datos[base];
      fila[radio + ancho + x] = datos[base + ancho - 1];
    }
    for (let x = 0; x < ancho; x++) fila[radio + x] = datos[base + x];
    for (let x = 0; x < ancho; x++) {
      const c = x + radio;
      let v = fila[c] * nucleo[0];
      for (let k = 1; k <= radio; k++) v += (fila[c - k] + fila[c + k]) * nucleo[k];
      horizontal[base + x] = v;
    }
  }

  // Vertical: se recorre por filas completas.
  const acumulado = new Float64Array(ancho);
  for (let y = 0; y < alto; y++) {
    const base = y * ancho;
    for (let x = 0; x < ancho; x++) acumulado[x] = horizontal[base + x] * nucleo[0];
    for (let k = 1; k <= radio; k++) {
      const arriba = Math.max(y - k, 0) * ancho;
      const abajo = Math.min(y + k, alto - 1) * ancho;
      const peso = nucleo[k];
      for (let x = 0; x < ancho; x++) acumulado[x] += (horizontal[arriba + x] + horizontal[abajo + x]) * peso;
    }
    for (let x = 0; x < ancho; x++) destino[base + x] = acumulado[x];
  }
  return salida;
}

/**
 * Sobel 3 x 3 sin normalizar, con borde replicado; magnitud L2.
 * @param {import('../nucleo/mapas.js').Mapa} mapa
 * @returns {{gx:import('../nucleo/mapas.js').Mapa, gy:import('../nucleo/mapas.js').Mapa, magnitud:import('../nucleo/mapas.js').Mapa}}
 * @throws {ErrorProfundidad} IMAGEN_INVALIDA
 */
export function gradiente(mapa) {
  validarPlano(mapa, 'mapa', [Float32Array]);
  const { ancho, alto, datos } = mapa;
  const gx = crearMapa(ancho, alto, 0);
  const gy = crearMapa(ancho, alto, 0);
  const magnitud = crearMapa(ancho, alto, 0);
  const dx = gx.datos;
  const dy = gy.datos;
  const m = magnitud.datos;
  for (let y = 0; y < alto; y++) {
    const fila = y * ancho;
    const arriba = y === 0 ? fila : fila - ancho;
    const abajo = y === alto - 1 ? fila : fila + ancho;
    for (let x = 0; x < ancho; x++) {
      const i = x === 0 ? 0 : x - 1;
      const d = x === ancho - 1 ? x : x + 1;
      const a = datos[arriba + i];
      const b = datos[arriba + x];
      const c = datos[arriba + d];
      const e = datos[fila + i];
      const f = datos[fila + d];
      const g = datos[abajo + i];
      const h = datos[abajo + x];
      const j = datos[abajo + d];
      const h1 = c - a + 2 * (f - e) + (j - g);
      const v1 = g - a + 2 * (h - b) + (j - c);
      const p = fila + x;
      dx[p] = h1;
      dy[p] = v1;
      m[p] = Math.sqrt(h1 * h1 + v1 * v1);
    }
  }
  return { gx, gy, magnitud };
}
