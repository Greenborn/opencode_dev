// Detección de caracteres: remapea los ids del modelo a los ids globales
// (ocr.yaml) por nombre, igual que app.py (image_ocr).
import { readFile } from 'node:fs/promises'
import { cargarModelo, tamanoEntrada, ort } from './onnx.js'
import { preprocess, postprocess } from './pre-post.js'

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
//   modelPath (obligatorio), globalNames (array), namesPath (ocr.yaml del
//   modelo, opcional, fallback si el ONNX no tiene metadatos), inputSize,
//   scoreThreshold, iouThreshold, maxDetections.
export async function detectarCaracteres(imageBuffer, opts) {
  const {
    modelPath,
    globalNames = [],
    namesPath = null,
    inputSize = 640,
    scoreThreshold = 0.25,
    iouThreshold = 0.45,
    maxDetections = 300,
  } = opts
  const { session, metadata } = await cargarModelo(modelPath)
  const size = tamanoEntrada(session, inputSize)

  let trained = parseOnnxNames(metadata.names)
  if (!trained.length && namesPath) {
    trained = parseNamesYaml(await readFile(namesPath, 'utf-8'))
  }
  if (!trained.length) trained = globalNames
  const nameMap = trained.length ? buildNameMap(trained, globalNames) : null

  const pre = await preprocess(imageBuffer, size)
  const inputName = session.inputNames[0]
  const feeds = { [inputName]: new ort.Tensor('float32', pre.tensor, [1, 3, size, size]) }
  const results = await session.run(feeds)
  const out = results[session.outputNames[0]]

  const dets = postprocess(out.data, out.dims, { h: pre.origH, w: pre.origW }, pre,
    scoreThreshold, iouThreshold, maxDetections, trained)
  return dets
    .map(d => {
      if (!nameMap) return { ...d, name: trained[d.id] ?? null }
      const gid = nameMap.get(d.id)
      return gid === undefined ? null : { ...d, id: gid, name: globalNames[gid] ?? null }
    })
    .filter(Boolean)
}
