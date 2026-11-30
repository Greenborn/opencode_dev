// Router Express: POST /  body { image_b64, model? } -> detecciones.
// Montar con: app.use('/image-ocr', createOcrRouter({...})).
import { existsSync } from 'node:fs'
import { Router } from 'express'
import { detectarCaracteres } from './detect.js'

// Opciones:
//   modelPath: ruta al .onnx por defecto (obligatorio si no hay resolveModel
//     o si el cliente no envía `model`).
//   classNamesPath: ruta al ocr.yaml global (o usar globalNames).
//   globalNames: array de nombres globales (alternativa a classNamesPath).
//   resolveModel: async (nombre) => ({ modelPath, namesPath? }) para elegir
//     un modelo por nombre (presets). Debe lanzar o devolver null si no existe.
//   inputSize, scoreThreshold, iouThreshold, maxDetections: parámetros de
//     inferencia (por defecto 640, 0.25, 0.45, 300).
export function createOcrRouter(opts = {}) {
  const {
    modelPath,
    classNamesPath,
    globalNames: globalNamesOpt,
    resolveModel,
    inputSize = 640,
    scoreThreshold = 0.25,
    iouThreshold = 0.45,
    maxDetections = 300,
  } = opts

  let globalNames = globalNamesOpt ?? null
  const loadGlobal = async () => {
    if (globalNames) return globalNames
    if (!classNamesPath) return []
    const { readFile } = await import('node:fs/promises')
    const { parseNamesYaml } = await import('./detect.js')
    globalNames = parseNamesYaml(await readFile(classNamesPath, 'utf-8'))
    return globalNames
  }

  const router = Router()
  router.post('/', async (req, res) => {
    try {
      const { image_b64: imageB64, model } = req.body || {}
      if (typeof imageB64 !== 'string' || !imageB64.length) {
        return res.status(400).json({ detail: 'invalid_base64' })
      }
      const buf = Buffer.from(imageB64, 'base64')
      if (!buf.length) return res.status(400).json({ detail: 'invalid_base64' })

      let target = { modelPath, namesPath: null }
      if (model) {
        if (!resolveModel) return res.status(404).json({ detail: `modelo_no_entrenado:${model}` })
        try {
          target = await resolveModel(model)
        } catch {
          target = null
        }
        if (!target || !target.modelPath) return res.status(404).json({ detail: `modelo_no_entrenado:${model}` })
      }
      if (!target.modelPath || !existsSync(target.modelPath)) {
        return res.status(404).json({ detail: `modelo_no_entrenado:${model ?? ''}` })
      }

      const dets = await detectarCaracteres(buf, {
        modelPath: target.modelPath,
        namesPath: target.namesPath ?? null,
        globalNames: await loadGlobal(),
        inputSize,
        scoreThreshold,
        iouThreshold,
        maxDetections,
      })
      return res.json(dets)
    } catch (e) {
      if (e?.code === 'invalid_image') return res.status(400).json({ detail: 'invalid_image' })
      console.error('ocr image-ocr Exception:', e)
      return res.status(500).json({ detail: 'error_ocr' })
    }
  })
  return router
}
