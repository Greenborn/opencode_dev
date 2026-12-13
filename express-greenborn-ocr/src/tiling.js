// División de imágenes grandes en tiles del tamaño de entrada del modelo
// (equivalente a back_detect/lib/tiling.js de ocr_para_bots).
import { nms } from './pre-post.js'

// Tiles de `size` x `size` arrancando en (-offset, -offset), recortados
// contra los bordes de la imagen.
export function tileGrid(width, height, size, offset = 0) {
  const grid = []
  for (let y = -offset; y < height; y += size) {
    const y0 = Math.max(0, y)
    const h = Math.min(height, y + size) - y0
    if (h <= 0) continue
    for (let x = -offset; x < width; x += size) {
      const x0 = Math.max(0, x)
      const w = Math.min(width, x + size) - x0
      if (w <= 0) continue
      grid.push({ x: x0, y: y0, w, h })
    }
  }
  return grid
}

// Dos pasadas: una alineada al origen y otra desplazada 50 %, para que un
// carácter cortado por el borde de un tile quede entero en otro.
export function planTiles(width, height, size) {
  if (width <= size && height <= size) return [{ x: 0, y: 0, w: width, h: height }]
  return [
    ...tileGrid(width, height, size, 0),
    ...tileGrid(width, height, size, Math.round(size / 2)),
  ]
}

// Copia un tile de una imagen RGB cruda { data, width, height }.
export function extractTile(img, { x, y, w, h }) {
  const data = Buffer.alloc(w * h * 3)
  for (let row = 0; row < h; row++) {
    const src = ((y + row) * img.width + x) * 3
    img.data.copy(data, row * w * 3, src, src + w * 3)
  }
  return { data, width: w, height: h }
}

// NMS global sobre las detecciones de todos los tiles.
export function mergeDetections(dets, iouTh, topk, names = []) {
  const containerIds = new Set()
  names.forEach((n, i) => {
    if (typeof n === 'string' && n.startsWith('_')) containerIds.add(i)
  })
  return nms(dets.map(d => [d.p1.x, d.p1.y, d.p2.x, d.p2.y]), dets.map(d => d.score),
    iouTh, topk, dets.map(d => d.id), true, containerIds).map(i => dets[i])
}
