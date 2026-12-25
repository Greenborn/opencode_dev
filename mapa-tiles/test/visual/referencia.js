// Referencia calculada por CPU: compone los tiles píxel por píxel en orden del pintor, sin usar nada del render.
// Solo toma de la proyección `tileAMundo` (dónde va cada celda) y `mundoATile` (para acotar qué celdas mirar).
import { MASCARA_ID, VOLTEO_D, VOLTEO_H, VOLTEO_V } from '@greenborn/mapa-tiles';

/** Las 8 orientaciones de una imagen, aplicando como Tiled: primero la diagonal y después H y V. */
export function orientaciones(datos, ancho, alto) {
  const salida = [];
  for (let k = 0; k < 8; k++) {
    const d = (k & 1) !== 0, v = (k & 2) !== 0, h = (k & 4) !== 0;
    if (d && ancho !== alto) { salida.push(null); continue; }
    let actual = datos;
    const aplicar = origen => {
      const nueva = new Uint8ClampedArray(ancho * alto * 4);
      for (let y = 0; y < alto; y++) {
        for (let x = 0; x < ancho; x++) {
          const [ox, oy] = origen(x, y);
          nueva.set(actual.subarray((oy * ancho + ox) * 4, (oy * ancho + ox) * 4 + 4), (y * ancho + x) * 4);
        }
      }
      actual = nueva;
    };
    if (d) aplicar((x, y) => [y, x]);
    if (h) aplicar((x, y) => [ancho - 1 - x, y]);
    if (v) aplicar((x, y) => [x, alto - 1 - y]);
    salida.push(actual);
  }
  return salida;
}

const indiceDeVolteo = celda => ((celda & VOLTEO_D) !== 0 ? 1 : 0) | ((celda & VOLTEO_V) !== 0 ? 2 : 0) | ((celda & VOLTEO_H) !== 0 ? 4 : 0);

/** Rango de celdas [tx0, ty0, tx1, ty1] que puede tocar el rectángulo de mundo, con margen de sobra. */
export function celdasCercanas(proyeccion, x0, y0, x1, y1, margenX, margenY) {
  const tile = new Int32Array(2), r = [Infinity, Infinity, -Infinity, -Infinity];
  for (const x of [x0 - margenX, x1 + margenX]) {
    for (const y of [y0 - margenY, y1 + margenY]) {
      proyeccion.mundoATile(x, y, tile);
      r[0] = Math.min(r[0], tile[0] - 3);
      r[1] = Math.min(r[1], tile[1] - 3);
      r[2] = Math.max(r[2], tile[0] + 3);
      r[3] = Math.max(r[3], tile[1] + 3);
    }
  }
  return r;
}

/**
 * @param {Object} o { ancho, alto (dispositivo), escala, x0, y0 (origen de la vista), mapa, imagenes (por id: 8
 *   orientaciones), anchoImagen, altoImagen, anclaX, anclaY, fondo (0xRRGGBB), visible(id) }
 * @returns {Uint8ClampedArray} RGBA, fila 0 arriba
 */
export function componer({ ancho, alto, escala, x0, y0, mapa, imagenes, anchoImagen, altoImagen, anclaX, anclaY, fondo, visible }) {
  const salida = new Uint8ClampedArray(ancho * alto * 4);
  for (let i = 0; i < salida.length; i += 4) salida.set([fondo >> 16, (fondo >> 8) & 255, fondo & 255, 255], i);
  const { proyeccion } = mapa, mundo = new Float64Array(2);
  for (const capa of mapa.capas) {
    const cx0 = x0 * capa.parallaxX - capa.desplazamientoX + (capa.parallaxX - 1) * (ancho / escala / 2);
    const cy0 = y0 * capa.parallaxY - capa.desplazamientoY + (capa.parallaxY - 1) * (alto / escala / 2);
    const [tx0, ty0, tx1, ty1] = celdasCercanas(proyeccion, cx0, cy0, cx0 + ancho / escala, cy0 + alto / escala,
      anchoImagen + Math.abs(anclaX), altoImagen + Math.abs(anclaY));
    const lista = [];
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const celda = mapa.obtenerCelda(capa.indice, tx, ty);
        if ((celda & MASCARA_ID) === 0) continue;
        proyeccion.tileAMundo(tx, ty, mundo);
        lista.push({ x: mundo[0] + anclaX, y: mundo[1] + anclaY, celda });
      }
    }
    // Orden del pintor: de arriba hacia abajo y, en la misma fila, de izquierda a derecha.
    lista.sort((a, b) => a.y - b.y || a.x - b.x);
    const tinte = [(capa.tinte >> 16) & 255, (capa.tinte >> 8) & 255, capa.tinte & 255];
    for (const { x, y, celda } of lista) {
      const imagen = imagenes[visible(celda & MASCARA_ID)][indiceDeVolteo(celda)];
      const desdeX = Math.max(0, Math.ceil((x - cx0) * escala - 0.5)), hastaX = Math.min(ancho, Math.ceil((x + anchoImagen - cx0) * escala - 0.5));
      const desdeY = Math.max(0, Math.ceil((y - cy0) * escala - 0.5)), hastaY = Math.min(alto, Math.ceil((y + altoImagen - cy0) * escala - 0.5));
      for (let py = desdeY; py < hastaY; py++) {
        const v = Math.floor(cy0 - y + (py + 0.5) / escala);
        for (let px = desdeX; px < hastaX; px++) {
          const u = Math.floor(cx0 - x + (px + 0.5) / escala);
          const t = (v * anchoImagen + u) * 4;
          if (imagen[t + 3] === 0) continue;   // el alfa de los tiles de prueba es 0 o 255
          const p = (py * ancho + px) * 4;
          salida[p] = imagen[t] * tinte[0] / 255;
          salida[p + 1] = imagen[t + 1] * tinte[1] / 255;
          salida[p + 2] = imagen[t + 2] * tinte[2] / 255;
        }
      }
    }
  }
  return salida;
}
