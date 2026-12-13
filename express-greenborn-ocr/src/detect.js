// Detección de caracteres: remapea los ids del modelo a los ids globales
// (ocr.yaml) por nombre, igual que app.py (image_ocr).
import { readFile } from 'node:fs/promises'
import { cargarModelo, tamanoEntrada, ort } from './onnx.js'
import { decodeImage, letterbox, postprocess } from './pre-post.js'
import { planTiles, extractTile, mergeDetections } from './tiling.js'

// Lista de nombres del ocr.yaml (línea `names: [...]`).
export function parseNamesYaml(text) {
  const m = /names:\s*\[(.*?)\]/s.exec(text)
  if (!m) return []
  return m[1].split(',')
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => (/^(['"]).*\1$/.test(p) ? p.slice(1, -1) : p))
}

// Nombres embebidos en el ONNX por YOLOv5: "{0: 'A', 1: 'B'}".
export function parseOnnxNames(raw) {
  if (!raw) return []
  const out = []
  const re = /(\d+)\s*:\s*(['"])(.*?)\2/g
  let m
  while ((m = re.exec(raw))) {
    const idx = Number(m[1])
    while (out.length <= idx) out.push(null)
    out[idx] = m[3]
  }
  return out
}

// id local del modelo -> id global, resuelto por nombre. Las clases que ya
// no existen en el global quedan fuera.
export function buildNameMap(trainedNames, globalNames) {
  const map = new Map()
  trainedNames.forEach((n, i) => {
    if (n != null && globalNames.includes(n)) map.set(i, globalNames.indexOf(n))
  })
  return map
}

// Opciones:
//   modelPath (obligatorio)
//   globalNames: lista global de clases. Si se indica, los ids se remapean a
//     esa lista y se descartan las clases que no estén en ella. Si falta o
//     está vacía, se usan los ids y nombres propios del modelo.
//   namesPath: ocr.yaml del modelo (si el ONNX no tiene metadatos).
//   tiles: divide las imágenes más grandes que la entrada del modelo.
//   maxDetections: máximo por inferencia; con tiles, el total de la imagen
//     se limita con maxDetectionsTotal.
//   inputSize, scoreThreshold, iouThreshold, maxTiles.
// Devuelve { detections, meta: { width, height, tiles, inputSize, classes, ms } }.
export async function detectarImagen(imageBuffer, opts) {
  const {
    modelPath,
    globalNames = [],
    namesPath = null,
    inputSize = 640,
    scoreThreshold = 0.25,
    iouThreshold = 0.45,
    maxDetections = 300,
    maxDetectionsTotal = 5000,
    tiles = false,
    maxTiles = 1000,
  } = opts ?? {}
  if (!modelPath) throw new Error('detectarImagen: falta modelPath')

  const { session, metadata } = await cargarModelo(modelPath)
  const size = tamanoEntrada(session, inputSize)

  let trained = parseOnnxNames(metadata.names)
  if (!trained.length && namesPath) {
    trained = parseNamesYaml(await readFile(namesPath, 'utf-8'))
  }
  if (!trained.length) trained = globalNames
  const nameMap = globalNames.length ? buildNameMap(trained, globalNames) : null

  const t0 = performance.now()
  const img = await decodeImage(imageBuffer)
  const plan = tiles
    ? planTiles(img.width, img.height, size)
    : [{ x: 0, y: 0, w: img.width, h: img.height }]
  if (plan.length > maxTiles) {
    const err = new Error(`La imagen requiere ${plan.length} tiles (máximo ${maxTiles})`)
    err.code = 'image_too_large'
    throw err
  }

  let dets = []
  for (const t of plan) {
    const parte = plan.length === 1 ? img : extractTile(img, t)
    const pre = letterbox(parte, size)
    const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', pre.tensor, [1, 3, size, size]) }
    const out = (await session.run(feeds))[session.outputNames[0]]
    const delTile = postprocess(out.data, out.dims, { h: t.h, w: t.w }, pre,
      scoreThreshold, iouThreshold, maxDetections, trained)
    for (const d of delTile) {
      dets.push({
        ...d,
        p1: { x: d.p1.x + t.x, y: d.p1.y + t.y },
        p2: { x: d.p2.x + t.x, y: d.p2.y + t.y },
      })
    }
  }
  if (plan.length > 1) dets = mergeDetections(dets, iouThreshold, maxDetectionsTotal, trained)

  const detections = dets
    .map(d => {
      if (!nameMap) return { ...d, name: trained[d.id] ?? null }
      const gid = nameMap.get(d.id)
      return gid === undefined ? null : { ...d, id: gid, name: globalNames[gid] ?? null }
    })
    .filter(Boolean)
  return {
    detections,
    meta: {
      width: img.width,
      height: img.height,
      tiles: plan.length,
      inputSize: size,
      classes: trained.length,
      ms: Math.round(performance.now() - t0),
    },
  }
}

// Igual que detectarImagen, pero devuelve solo el array de detecciones.
export async function detectarCaracteres(imageBuffer, opts) {
  return (await detectarImagen(imageBuffer, opts)).detections
}
