// Modelos en una carpeta con la estructura de ocr_para_bots:
//   <dir>/<nombre>/weights/best.onnx
import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'

// Devuelve { listModels, resolveModel } para pasar a createOcrRouter.
// permitidos (array, opcional): expone solo esos nombres.
export function modelosDeCarpeta(dir, { permitidos = null } = {}) {
  if (!dir) throw new Error('modelosDeCarpeta: falta la carpeta de modelos')

  async function listModels() {
    const entradas = await readdir(dir, { withFileTypes: true })
    const modelos = []
    for (const e of entradas) {
      if (!e.isDirectory() || (permitidos && !permitidos.includes(e.name))) continue
      try {
        const s = await stat(path.join(dir, e.name, 'weights', 'best.onnx'))
        modelos.push({ name: e.name, sizeBytes: s.size, mtime: s.mtime.toISOString() })
      } catch (err) {
        // Carpeta sin modelo entrenado: se omite del listado.
        console.log(`ocr: modelo "${e.name}" omitido (${err.code ?? err.message})`)
      }
    }
    return modelos.sort((a, b) => a.name.localeCompare(b.name))
  }

  // El nombre viene del cliente: solo se acepta si coincide con una carpeta
  // listada, así no puede salir de `dir`.
  async function resolveModel(nombre) {
    const existe = (await listModels()).some(m => m.name === nombre)
    return existe ? { modelPath: path.join(dir, nombre, 'weights', 'best.onnx') } : null
  }

  return { listModels, resolveModel }
}
