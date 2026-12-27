// Agregación SGM (PLAN_PROFUNDIDAD_3D.md, anexo A.2). Archivo interno de la tarea T06.

const DX = [1, -1, 0, 0, 1, -1, 1, -1];
const DY = [0, 0, 1, -1, 1, 1, -1, -1];

/**
 * @param {Uint8Array} C costo, índice (y * W + x) * D + d
 * @param {Uint8Array} gris imagen izquierda: P2 baja donde cambia el gris
 * @param {Function|null} alTerminarDireccion (hechas) tras cada dirección
 * @returns {Uint16Array} S, con el mismo índice que C
 */
export function agregar(C, gris, W, H, D, { P1, P2, P2min, direcciones }, alTerminarDireccion = null) {
  const S = new Uint16Array(W * H * D), paso = D + 2; // una celda de guarda a cada lado de d
  // P2 según el salto de gris: cambiar de profundidad es barato donde hay borde.
  const tablaP2 = new Int32Array(256);
  for (let salto = 0; salto < 256; salto++) tablaP2[salto] = Math.max(P2min, ((P2 * 8) / (8 + salto)) | 0);
  for (let k = 0; k < direcciones; k++) {
    const dx = DX[k], dy = DY[k];
    let previa = new Uint16Array(W * paso).fill(65535), actual = new Uint16Array(W * paso).fill(65535);
    let minPrevia = new Uint16Array(W), minActual = new Uint16Array(W);
    const alReves = dy < 0, derecha = dx >= 0;
    for (let yy = 0; yy < H; yy++) {
      const y = alReves ? H - 1 - yy : yy;
      for (let xx = 0; xx < W; xx++) {
        const x = derecha ? xx : W - 1 - xx, i = y * W + x, o = i * D, q = x * paso + 1, px = x - dx, py = y - dy;
        let m = 65535;
        if (px < 0 || px >= W || py < 0 || py >= H) {
          for (let d = 0; d < D; d++) {
            const c = C[o + d];
            actual[q + d] = c;
            S[o + d] += c;
            if (c < m) m = c;
          }
          minActual[x] = m;
          continue;
        }
        const L = dy === 0 ? actual : previa, m0 = (dy === 0 ? minActual : minPrevia)[px], p = px * paso + 1;
        const tope = m0 + tablaP2[Math.abs(gris[i] - gris[py * W + px])];
        let a = 65535, b = L[p];
        for (let d = 0; d < D; d++) {
          const c = L[p + d + 1];
          let v = b;
          if (a + P1 < v) v = a + P1;
          if (c + P1 < v) v = c + P1;
          if (tope < v) v = tope;
          v += C[o + d] - m0;
          actual[q + d] = v;
          S[o + d] += v;
          if (v < m) m = v;
          a = b;
          b = c;
        }
        minActual[x] = m;
      }
      if (dy !== 0) {
        let t = previa;
        previa = actual;
        actual = t;
        t = minPrevia;
        minPrevia = minActual;
        minActual = t;
      }
    }
    if (alTerminarDireccion !== null) alTerminarDireccion(k + 1);
  }
  return S;
}
