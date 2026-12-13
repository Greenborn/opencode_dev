// Preprocesado (letterbox) y postprocesado (decodificación YOLOv5 + NMS)
// equivalentes a app.py de ocr_para_bots.
import sharp from 'sharp'

export const NESTED_CONTAINMENT = 0.9
export const NESTED_AREA_RATIO = 0.8

// round() de Python (redondeo bancario: .5 al par más cercano).
export function pyRound(x) {
  const f = Math.floor(x)
  const d = x - f
  if (d > 0.5) return f + 1
  if (d < 0.5) return f
  return f % 2 === 0 ? f : f + 1
}

// Decodifica la imagen a RGB crudo con la orientación EXIF aplicada.
export async function decodeImage(imageBuffer) {
  try {
    const { data, info } = await sharp(imageBuffer).rotate().toColourspace('srgb').removeAlpha()
      .raw().toBuffer({ resolveWithObject: true })
    return { data, width: info.width, height: info.height }
  } catch (e) {
    const err = new Error('invalid_image')
    err.code = 'invalid_image'
    err.cause = e
    throw err
  }
}

export async function preprocess(imageBuffer, size) {
  return letterbox(await decodeImage(imageBuffer), size)
}

// Redimensiona una imagen RGB cruda con bilinear (como cv2.INTER_LINEAR) y la
// centra sobre un lienzo size x size relleno con gris 114. Devuelve el tensor
// CHW normalizado y los parámetros para deshacer la transformación.
export function letterbox({ data, width: W, height: H }, size) {
  const r = size / Math.max(H, W)
  const newW = Math.max(1, pyRound(W * r))
  const newH = Math.max(1, pyRound(H * r))
  const dw = size - newW
  const dh = size - newH
  const top = pyRound(dh / 2)
  const left = pyRound(dw / 2)

  const plane = size * size
  const out = new Float32Array(3 * plane).fill(114 / 255)
  const sxScale = W / newW
  const syScale = H / newH
  for (let y = 0; y < newH; y++) {
    let sy = (y + 0.5) * syScale - 0.5
    if (sy < 0) sy = 0
    let y0 = Math.floor(sy)
    if (y0 > H - 1) y0 = H - 1
    const y1 = Math.min(y0 + 1, H - 1)
    const fy = sy - y0
    for (let x = 0; x < newW; x++) {
      let sx = (x + 0.5) * sxScale - 0.5
      if (sx < 0) sx = 0
      let x0 = Math.floor(sx)
      if (x0 > W - 1) x0 = W - 1
      const x1 = Math.min(x0 + 1, W - 1)
      const fx = sx - x0
      const i00 = (y0 * W + x0) * 3
      const i01 = (y0 * W + x1) * 3
      const i10 = (y1 * W + x0) * 3
      const i11 = (y1 * W + x1) * 3
      const oy = y + top
      const ox = x + left
      for (let c = 0; c < 3; c++) {
        const v = (data[i00 + c] * (1 - fx) + data[i01 + c] * fx) * (1 - fy)
          + (data[i10 + c] * (1 - fx) + data[i11 + c] * fx) * fy
        out[c * plane + oy * size + ox] = Math.round(v) / 255
      }
    }
  }
  return { tensor: out, r, dw, dh, size, origW: W, origH: H }
}

export function iouCaja(a, b) {
  const x1 = Math.max(a[0], b[0])
  const y1 = Math.max(a[1], b[1])
  const x2 = Math.min(a[2], b[2])
  const y2 = Math.min(a[3], b[3])
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  const area1 = (a[2] - a[0]) * (a[3] - a[1])
  const area2 = (b[2] - b[0]) * (b[3] - b[1])
  return inter / (area1 + area2 - inter + 1e-9)
}

function areaCaja(b) {
  return Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1])
}

// NMS class-aware y nested-aware (ver app.py: nms). `boxes` es un array de
// [x1,y1,x2,y2]; `ids` la clase de cada caja; `containerIds` (Set) las clases
// con prefijo "_" que pueden contener a otra de la misma clase.
export function nms(boxes, scores, iouTh, topk, ids, nested = true, containerIds = null) {
  let idxs = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a])
  const selected = []
  while (idxs.length > 0 && selected.length < topk) {
    const i = idxs[0]
    selected.push(i)
    if (idxs.length === 1) break
    const rest = idxs.slice(1)
    const bi = boxes[i]
    const suppress = rest.map(j => ids[j] === ids[i] && iouCaja(bi, boxes[j]) > iouTh)
    const isContainer = nested && containerIds !== null && containerIds.has(ids[i])
    if (isContainer) {
      const areaI = areaCaja(bi)
      rest.forEach((j, k) => {
        if (!suppress[k]) return
        const bj = boxes[j]
        const ax1 = Math.max(bi[0], bj[0])
        const ay1 = Math.max(bi[1], bj[1])
        const ax2 = Math.min(bi[2], bj[2])
        const ay2 = Math.min(bi[3], bj[3])
        const inter = Math.max(0, ax2 - ax1) * Math.max(0, ay2 - ay1)
        const areaR = areaCaja(bj)
        const amin = Math.min(areaI, areaR)
        const amax = Math.max(areaI, areaR)
        const keepNested = inter / Math.max(amin, 1e-9) >= NESTED_CONTAINMENT
          && amin / Math.max(amax, 1e-9) <= NESTED_AREA_RATIO
          && amin > 0 && amax > 0
        if (keepNested) suppress[k] = false
      })
    }
    idxs = rest.filter((_, k) => !suppress[k])
  }
  return selected
}

// Decodifica la salida YOLOv5 [1, N, 5+C] (o [N, 5+C]) a detecciones en
// coordenadas de la imagen original.
export function postprocess(data, dims, imgShape, pre, scoreTh, iouTh, topk, names = []) {
  const { r, dw, dh } = pre
  const N = dims.length === 3 ? dims[1] : dims[0]
  const F = dims.length === 3 ? dims[2] : dims[1]
  const cand = []
  const scores = []
  const ids = []
  for (let i = 0; i < N; i++) {
    const o = i * F
    const cx = data[o]
    const cy = data[o + 1]
    const w = data[o + 2]
    const h = data[o + 3]
    const conf = data[o + 4]
    let best = -Infinity
    let bestId = 0
    for (let c = 5; c < F; c++) {
      if (data[o + c] > best) {
        best = data[o + c]
        bestId = c - 5
      }
    }
    const score = conf * best
    if (!(score >= scoreTh)) continue
    const x1 = Math.min(Math.max((cx - w / 2 - dw / 2) / r, 0), imgShape.w - 1)
    const y1 = Math.min(Math.max((cy - h / 2 - dh / 2) / r, 0), imgShape.h - 1)
    const x2 = Math.min(Math.max(x1 + w / r, 0), imgShape.w - 1)
    const y2 = Math.min(Math.max(y1 + h / r, 0), imgShape.h - 1)
    cand.push([x1, y1, x2, y2])
    scores.push(score)
    ids.push(bestId)
  }
  const containerIds = new Set()
  names.forEach((n, i) => {
    if (typeof n === 'string' && n.startsWith('_')) containerIds.add(i)
  })
  const sel = nms(cand, scores, iouTh, topk, ids, true, containerIds)
  return sel.map(i => {
    const [x1, y1, x2, y2] = cand[i]
    return {
      id: ids[i],
      score: scores[i],
      p1: { x: Math.trunc(x1), y: Math.trunc(y1) },
      p2: { x: Math.trunc(x2), y: Math.trunc(y2) },
    }
  })
}
