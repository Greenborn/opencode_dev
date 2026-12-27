// Transformada Census. Archivo interno de la tarea T06 de PLAN_PROFUNDIDAD_3D.md.

/** Medio ancho y medio alto de la ventana de 9 x 7. */
const RADIO_X = 4;
const RADIO_Y = 3;
/** Cantidad de bits del descriptor y, por lo tanto, costo máximo. */
export const COSTO_MAXIMO = 62;

/**
 * Census 9 x 7: dos palabras de 31 bits por píxel. Bit en 1 si `vecino < centro - tolerancia`.
 * En el contorno de 4 y 3 px la ventana repite el borde de la imagen: si quedara sin calcular, las columnas de la
 * derecha sin descriptor arruinarían los emparejados vecinos.
 * @param {import('../nucleo/mapas.js').ImagenGris} imagen
 * @param {number} tolerancia en niveles de gris
 * @returns {{bajo:Uint32Array, alto:Uint32Array}}
 */
export function census(imagen, tolerancia) {
  const W = imagen.ancho, H = imagen.alto, g = imagen.datos;
  const bajo = new Uint32Array(W * H), alto = new Uint32Array(W * H);
  // Copia con el borde replicado: el bucle principal no necesita comprobar límites.
  const WA = W + 2 * RADIO_X, HA = H + 2 * RADIO_Y;
  const e = new Uint8Array(WA * HA);
  for (let y = 0; y < HA; y++) {
    const fila = Math.min(H - 1, Math.max(0, y - RADIO_Y)) * W;
    for (let x = 0; x < WA; x++) e[y * WA + x] = g[fila + Math.min(W - 1, Math.max(0, x - RADIO_X))];
  }
  const desplazamientos = new Int32Array(COSTO_MAXIMO);
  let n = 0;
  for (let j = -RADIO_Y; j <= RADIO_Y; j++) {
    for (let i = -RADIO_X; i <= RADIO_X; i++) {
      if (i !== 0 || j !== 0) desplazamientos[n++] = j * WA + i;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = (y + RADIO_Y) * WA + x + RADIO_X, limite = e[p] - tolerancia;
      let a = 0, b = 0;
      // (v - limite) >>> 31 vale 1 solo si v < limite.
      for (let k = 0; k < 31; k++) a = (a << 1) | ((e[p + desplazamientos[k]] - limite) >>> 31);
      for (let k = 31; k < 62; k++) b = (b << 1) | ((e[p + desplazamientos[k]] - limite) >>> 31);
      bajo[y * W + x] = a;
      alto[y * W + x] = b;
    }
  }
  return { bajo, alto };
}
