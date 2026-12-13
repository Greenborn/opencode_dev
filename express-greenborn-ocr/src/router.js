// Router Express. Montar con: app.use('/image-ocr', createOcrRouter({...})).
//   POST /        body { image_b64, model?, tiles?, score?, iou?, meta? }
//   GET  /models  modelos disponibles (solo si se pasa listModels)
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { Router } from 'express'
import { detectarImagen, parseNamesYaml } from './detect.js'

// Umbral enviado por el cliente: undefined si no vino, null si es inválido.
function leerUmbral(v) {
  if (v === undefined || v === null) return undefined
  return typeof v === 'number' && v >= 0 && v <= 1 ? v : null
}

// Opciones:
//   modelPath: ruta al .onnx por defecto (obligatorio si no hay resolveModel
//     o si el cliente no envía `model`).
//   classNamesPath: ruta al ocr.yaml global (o usar globalNames).
//   globalNames: array de nombres globales (alternativa a classNamesPath).
//     Sin ninguno de los dos se usan las clases propias de cada modelo.
//   resolveModel: async (nombre) => ({ modelPath, namesPath? }) para elegir
//     un modelo por nombre (presets). Debe lanzar o devolver null si no existe.
//   listModels: async () => [{ name, ... }] para habilitar GET /models.
//   tiles: valor por defecto de `tiles` (false).
//   inputSize, scoreThreshold, iouThreshold, maxDetections,
//   maxDetectionsTotal, maxTiles: parámetros de inferencia (ver detect.js).
export function createOcrRouter(opts = {}) {
  const {
    modelPath,
    classNamesPath,
    globalNames: globalNamesOpt,
    resolveModel,
    listModels,
    tiles: tilesDefault = false,
    inputSize = 640,
    scoreThreshold = 0.25,
    iouThreshold = 0.45,
    maxDetections = 300,
    maxDetectionsTotal,
    maxTiles,
  } = opts

  let globalNames = globalNamesOpt ?? null
  const loadGlobal = async () => {
    if (globalNames) return globalNames
    if (!classNamesPath) return []
    globalNames = parseNamesYaml(await readFile(classNamesPath, 'utf-8'))
    if (!globalNames.length) console.warn(`ocr: ${classNamesPath} no tiene nombres de clase; se usan los del modelo`)
    return globalNames
  }

  const router = Router()

  if (listModels) {
    router.get('/models', async (req, res) => {
      try {
        return res.json(await listModels())
      } catch (e) {
        console.error('ocr models Exception:', e)
        return res.status(500).json({ detail: 'error_modelos' })
      }
    })
  }

  router.post('/', async (req, res) => {
    try {
      const { image_b64: imageB64, model, tiles, meta } = req.body || {}
      if (typeof imageB64 !== 'string' || !imageB64.length) {
        return res.status(400).json({ detail: 'invalid_base64' })
      }
      const buf = Buffer.from(imageB64, 'base64')
      if (!buf.length) return res.status(400).json({ detail: 'invalid_base64' })

      const score = leerUmbral(req.body.score)
      if (score === null) return res.status(400).json({ detail: 'invalid_param:score' })
      const iou = leerUmbral(req.body.iou)
      if (iou === null) return res.status(400).json({ detail: 'invalid_param:iou' })
      if (tiles !== undefined && typeof tiles !== 'boolean') {
        return res.status(400).json({ detail: 'invalid_param:tiles' })
      }

      let target = { modelPath, namesPath: null }
      if (model) {
        if (!resolveModel) return res.status(404).json({ detail: `modelo_no_entrenado:${model}` })
        try {
          target = await resolveModel(model)
        } catch (e) {
          console.error(`ocr resolveModel(${model}):`, e)
          target = null
        }
        if (!target || !target.modelPath) return res.status(404).json({ detail: `modelo_no_entrenado:${model}` })
      }
      if (!target.modelPath || !existsSync(target.modelPath)) {
        return res.status(404).json({ detail: `modelo_no_entrenado:${model ?? ''}` })
      }

      const result = await detectarImagen(buf, {
        modelPath: target.modelPath,
        namesPath: target.namesPath ?? null,
        globalNames: await loadGlobal(),
        tiles: tiles ?? tilesDefault,
        inputSize,
        scoreThreshold: score ?? scoreThreshold,
        iouThreshold: iou ?? iouThreshold,
        maxDetections,
        maxDetectionsTotal,
        maxTiles,
      })
      return res.json(meta === true ? result : result.detections)
    } catch (e) {
      if (e?.code === 'invalid_image') {
        console.log('ocr: imagen inválida:', e.cause?.message)
        return res.status(400).json({ detail: 'invalid_image' })
      }
      if (e?.code === 'image_too_large') {
        console.log('ocr:', e.message)
        return res.status(413).json({ detail: 'image_too_large' })
      }
      console.error('ocr image-ocr Exception:', e)
      return res.status(500).json({ detail: 'error_ocr' })
    }
  })
  return router
}
