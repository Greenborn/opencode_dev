// Selección, subpíxel, consistencia y regiones. Archivo interno de la tarea T06 de PLAN_PROFUNDIDAD_3D.md.

/**
 * Disparidad de menor costo por píxel, con consistencia izquierda-derecha y subpíxel por parábola.
 * Queda NaN el píxel inválido, el que se empareja fuera de la otra imagen y el inconsistente.
 * @param {Uint16Array} S costo agregado, índice (y * W + x) * D + d
 * @returns {Float32Array} d = xi - xd, de W * H
 */
export function seleccionar(S, W, H, D, dispMin, toleranciaLR, validaI, validaD) {
  const salida = new Float32Array(W * H).fill(NaN);
  const mi = validaI === null ? null : validaI.datos, md = validaD === null ? null : validaD.datos;
  const mejorIzq = new Int32Array(W), mejorDer = new Int32Array(W), costoDer = new Int32Array(W);
  for (let y = 0; y < H; y++) {
    const fila = y * W;
    costoDer.fill(65536);
    mejorDer.fill(0);
    // Una sola pasada: el mínimo de la izquierda y, leyendo en diagonal, el de la derecha.
    for (let x = 0; x < W; x++) {
      if (mi !== null && mi[fila + x] === 0) continue;
      const o = (fila + x) * D;
      let m = 65536, k = 0;
      for (let d = 0; d < D; d++) {
        const v = S[o + d], xd = x - dispMin - d;
        if (v < m) { m = v; k = d; }
        if (xd >= 0 && xd < W && v < costoDer[xd]) { costoDer[xd] = v; mejorDer[xd] = d; }
      }
      mejorIzq[x] = k;
    }
    for (let x = 0; x < W; x++) {
      const i = fila + x;
      if (mi !== null && mi[i] === 0) continue;
      const k = mejorIzq[x], xd = x - dispMin - k;
      if (xd < 0 || xd >= W) continue;
      if (md !== null && md[fila + xd] === 0) continue;
      if (Math.abs(mejorDer[xd] - k) > toleranciaLR) continue;
      let delta = 0;
      // Sin corrección en los extremos del rango ni en el de la imagen: allí un vecino vale 62 por estar fuera y
      // sesgaría la parábola.
      if (k > 0 && k < D - 1 && xd > 0 && xd < W - 1) {
        const o = i * D, a = S[o + k - 1], m = S[o + k], b = S[o + k + 1], den = a - 2 * m + b;
        if (den !== 0) delta = (0.5 * (a - b)) / den;
      }
      salida[i] = dispMin + k + delta;
    }
  }
  return salida;
}

/**
 * Invalida las regiones (4 vecinos, salto de hasta 1 px) con menos de `minimo` píxeles.
 * @param {Float32Array} datos disparidad de W * H, NaN = inválido
 */
export function quitarRegionesEnSitio(datos, W, H, minimo) {
  if (minimo <= 1) return;
  const n = W * H;
  const visto = new Uint8Array(n), cola = new Int32Array(n);
  for (let semilla = 0; semilla < n; semilla++) {
    if (visto[semilla] === 1 || Number.isNaN(datos[semilla])) continue;
    visto[semilla] = 1;
    cola[0] = semilla;
    let fin = 1;
    for (let inicio = 0; inicio < fin; inicio++) {
      const i = cola[inicio], x = i % W, d = datos[i];
      // Con un vecino NaN la comparación da false y no se suma.
      let j = i - 1;
      if (x > 0 && visto[j] === 0 && Math.abs(datos[j] - d) <= 1) { visto[j] = 1; cola[fin++] = j; }
      j = i + 1;
      if (x < W - 1 && visto[j] === 0 && Math.abs(datos[j] - d) <= 1) { visto[j] = 1; cola[fin++] = j; }
      j = i - W;
      if (j >= 0 && visto[j] === 0 && Math.abs(datos[j] - d) <= 1) { visto[j] = 1; cola[fin++] = j; }
      j = i + W;
      if (j < n && visto[j] === 0 && Math.abs(datos[j] - d) <= 1) { visto[j] = 1; cola[fin++] = j; }
    }
    if (fin < minimo) {
      for (let k = 0; k < fin; k++) datos[cola[k]] = NaN;
    }
  }
}
